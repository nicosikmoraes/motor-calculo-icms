import type { AuthSession, CardCheckoutSubmission, DonationOption, DonationOrderSummary } from '@motor/contracts'

/** Onde o JWT fica guardado. No navegador é o sessionStorage: some quando a aba fecha. */
export interface TokenStore {
  read(): string | null
  write(token: string): void
  clear(): void
}

export interface ApiClientOptions {
  baseUrl: string
  store: TokenStore
  fetcher?: typeof fetch
  /** Chamado quando a API recusa o token (expirou ou foi adulterado). */
  onExpired?: () => void
}

const OFFLINE = 'O servidor está acordando ou fora do ar. Tente de novo em alguns segundos.'
const UNAVAILABLE = 'Não foi possível concluir agora. Tente novamente mais tarde.'
const EXPIRED = 'Sua sessão expirou. Entre de novo.'

type Envelope = { status: number; data: unknown }

/**
 * Cliente HTTP da landing. Fala com a mesma API NestJS do desktop, mas daqui do navegador:
 * entra, guarda o JWT e o envia como "Authorization: Bearer" em toda rota protegida.
 * O valor da doação nunca sai daqui: a API cobra o valor gravado no pedido.
 */
export function createApiClient(options: ApiClientOptions) {
  const base = options.baseUrl.replace(/\/+$/, '')
  const fetcher = options.fetcher ?? ((input, init) => fetch(input, init))

  async function send(path: string, init: RequestInit = {}, authenticated = true): Promise<Envelope> {
    const headers = new Headers(init.headers)
    const token = options.store.read()
    if (authenticated && token) headers.set('Authorization', `Bearer ${token}`)
    let response: Response
    try {
      response = await fetcher(`${base}${path}`, { ...init, headers })
    } catch {
      throw new Error(OFFLINE)
    }
    if (authenticated && response.status === 401) {
      options.store.clear()
      options.onExpired?.()
      throw new Error(EXPIRED)
    }
    const body: unknown = await response.json().catch(() => null)
    const data = body && typeof body === 'object' && 'data' in body ? (body as { data: unknown }).data : undefined
    return { status: response.status, data }
  }

  const json = (method: string, body: unknown, headers: Record<string, string> = {}): RequestInit =>
    ({ method, headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) })

  function orderOf(data: unknown): DonationOrderSummary {
    const order = data as DonationOrderSummary | undefined
    if (!order || typeof order.orderId !== 'string' || typeof order.status !== 'string') throw new Error(UNAVAILABLE)
    return order
  }

  async function me(): Promise<AuthSession> {
    const { status, data } = await send('/auth/me')
    const user = data as { email?: unknown; role?: unknown } | undefined
    if (status !== 200 || typeof user?.email !== 'string') throw new Error(UNAVAILABLE)
    return { email: user.email, role: user.role === 'ADMIN' ? 'ADMIN' : 'SUPPORTER' }
  }

  async function signIn(email: string, password: string): Promise<AuthSession> {
    const { status, data } = await send('/auth/login', json('POST', { email, password }), false)
    if (status === 401) throw new Error('E-mail ou senha incorretos.')
    if (status === 400) throw new Error('Confira o e-mail e a senha.')
    const token = (data as { accessToken?: unknown } | undefined)?.accessToken
    if (status !== 200 || typeof token !== 'string') throw new Error(UNAVAILABLE)
    options.store.write(token)
    return me()
  }

  return {
    signIn,

    async register(email: string, password: string): Promise<AuthSession> {
      const { status } = await send('/auth/register', json('POST', { email, password }), false)
      if (status === 409) throw new Error('Já existe uma conta com este e-mail. Entre com ela.')
      if (status === 400) throw new Error('Use um e-mail válido e uma senha de 8 a 72 caracteres (letras acentuadas contam como 2).')
      if (status !== 201) throw new Error(UNAVAILABLE)
      return signIn(email, password)
    },

    /** Recupera a sessão guardada (aba recarregada). Sem token, ou token vencido, volta null. */
    async restore(): Promise<AuthSession | null> {
      if (!options.store.read()) return null
      try { return await me() } catch { options.store.clear(); return null }
    },

    signOut(): void {
      options.store.clear()
    },

    async options(): Promise<DonationOption[]> {
      const { status, data } = await send('/donation-options')
      if (status !== 200 || !Array.isArray(data)) throw new Error(UNAVAILABLE)
      return data as DonationOption[]
    },

    async publicKey(): Promise<string> {
      const { status, data } = await send('/payments/mercadopago/configuration')
      const key = (data as { publicKey?: unknown } | undefined)?.publicKey
      if (status !== 200 || typeof key !== 'string') throw new Error('O pagamento por cartão está indisponível agora.')
      return key
    },

    async createOrder(intent: string, optionId: string): Promise<DonationOrderSummary> {
      const { status, data } = await send('/donation-orders/mercadopago', json('POST', { optionId }, { 'X-Donation-Intent': intent }))
      if (status === 404) throw new Error('Essa opção de apoio não está mais disponível.')
      if (status !== 200 && status !== 201) throw new Error(UNAVAILABLE)
      return orderOf(data)
    },

    async getOrder(orderId: string, intent: string): Promise<DonationOrderSummary | null> {
      const { status, data } = await send(`/donation-orders/mercadopago/${encodeURIComponent(orderId)}`, { headers: { 'X-Donation-Intent': intent } })
      if (status === 404) return null
      if (status !== 200) throw new Error(UNAVAILABLE)
      return orderOf(data)
    },

    async chargeCard(orderId: string, intent: string, operation: string, card: CardCheckoutSubmission) {
      const body: CardCheckoutSubmission = {
        token: card.token, payment_method_id: card.payment_method_id,
        ...(card.issuer_id ? { issuer_id: card.issuer_id } : {}),
        identification: { type: 'CPF', number: card.identification.number },
      }
      const { status, data } = await send(`/donation-orders/${encodeURIComponent(orderId)}/card-attempts`,
        json('POST', body, { 'X-Donation-Intent': intent, 'Idempotency-Key': operation }))
      if (status === 409) throw new Error('Este pedido já tem um pagamento em andamento ou concluído.')
      if (status === 404) throw new Error('Pedido não encontrado.')
      if (status === 400) throw new Error('Não foi possível ler os dados do cartão.')
      if (status !== 200 && status !== 202) throw new Error(UNAVAILABLE)
      return { order: orderOf(data), inFlight: status === 202 }
    },
  }
}

export type ApiClient = ReturnType<typeof createApiClient>

/** Guarda o token só nesta aba. Se o navegador bloquear o storage, a sessão vive na memória. */
export function sessionTokenStore(key = 'contabilinico.web.token'): TokenStore {
  let memory: string | null = null
  return {
    read() { try { return sessionStorage.getItem(key) } catch { return memory } },
    write(token) { memory = token; try { sessionStorage.setItem(key, token) } catch { /* fica na memória */ } },
    clear() { memory = null; try { sessionStorage.removeItem(key) } catch { /* nada guardado */ } },
  }
}

import { describe, expect, it, vi } from 'vitest'
import { createApiClient, type TokenStore } from '../src/api/client'

function memoryStore(initial: string | null = null): TokenStore & { value: string | null } {
  return {
    value: initial,
    read() { return this.value },
    write(token) { this.value = token },
    clear() { this.value = null },
  }
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

describe('cliente da API na landing', () => {
  it('entra, guarda o token e o envia como Bearer nas chamadas seguintes', async () => {
    const store = memoryStore()
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(json(200, { data: { accessToken: 'tok-123', tokenType: 'Bearer', expiresIn: 3600 } }))
      .mockResolvedValueOnce(json(200, { data: { id: 'u1', email: 'a@b.com', role: 'SUPPORTER' } }))
    const api = createApiClient({ baseUrl: 'https://api.example/', fetcher, store })

    const session = await api.signIn('a@b.com', 'senha-segura')

    expect(session).toEqual({ email: 'a@b.com', role: 'SUPPORTER' })
    expect(store.value).toBe('tok-123')
    const [url, init] = fetcher.mock.calls[1]!
    expect(url).toBe('https://api.example/auth/me')
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer tok-123')
  })

  it('traduz 401 do login em mensagem para a pessoa, sem guardar token', async () => {
    const store = memoryStore()
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(json(401, { error: { statusCode: 401, message: 'Credenciais inválidas' } }))
    const api = createApiClient({ baseUrl: 'https://api.example', fetcher, store })

    await expect(api.signIn('a@b.com', 'errada123')).rejects.toThrow('E-mail ou senha incorretos.')
    expect(store.value).toBeNull()
  })

  it('cadastra e já entra; e-mail repetido vira mensagem clara', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(json(201, { data: { id: 'u1', email: 'a@b.com', role: 'SUPPORTER' } }))
      .mockResolvedValueOnce(json(200, { data: { accessToken: 'tok-9', tokenType: 'Bearer', expiresIn: 3600 } }))
      .mockResolvedValueOnce(json(200, { data: { id: 'u1', email: 'a@b.com', role: 'SUPPORTER' } }))
    const api = createApiClient({ baseUrl: 'https://api.example', fetcher, store: memoryStore() })
    await expect(api.register('a@b.com', 'senha-segura')).resolves.toEqual({ email: 'a@b.com', role: 'SUPPORTER' })

    const repeated = createApiClient({
      baseUrl: 'https://api.example', store: memoryStore(),
      fetcher: vi.fn<typeof fetch>().mockResolvedValue(json(409, { error: { statusCode: 409, message: 'x' } })),
    })
    await expect(repeated.register('a@b.com', 'senha-segura')).rejects.toThrow('Já existe uma conta com este e-mail.')
  })

  it('token expirado (401) limpa a sessão e avisa quem estiver ouvindo', async () => {
    const store = memoryStore('tok-velho')
    const expired = vi.fn()
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(json(401, { error: { statusCode: 401, message: 'Não autenticado' } }))
    const api = createApiClient({ baseUrl: 'https://api.example', fetcher, store, onExpired: expired })

    await expect(api.options()).rejects.toThrow('Sua sessão expirou. Entre de novo.')
    expect(store.value).toBeNull()
    expect(expired).toHaveBeenCalledOnce()
  })

  it('cria o pedido com a intenção e cobra o cartão sem nunca mandar o valor', async () => {
    const order = { orderId: 'o1', amount: '10.00', currency: 'BRL', status: 'pendente' }
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(json(201, { data: order }))
      .mockResolvedValueOnce(json(202, { data: { ...order, status: 'em_analise' } }))
    const api = createApiClient({ baseUrl: 'https://api.example', fetcher, store: memoryStore('tok') })

    await api.createOrder('intencao-0123456789', 'opt-10')
    const charged = await api.chargeCard('o1', 'intencao-0123456789', 'operacao-1', {
      token: 'card-tok', payment_method_id: 'visa', identification: { type: 'CPF', number: '12345678909' },
    })

    const [createUrl, createInit] = fetcher.mock.calls[0]!
    expect(createUrl).toBe('https://api.example/donation-orders/mercadopago')
    expect(new Headers(createInit?.headers).get('X-Donation-Intent')).toBe('intencao-0123456789')
    expect(JSON.parse(String(createInit?.body))).toEqual({ optionId: 'opt-10' })

    const [, chargeInit] = fetcher.mock.calls[1]!
    expect(new Headers(chargeInit?.headers).get('Idempotency-Key')).toBe('operacao-1')
    expect(JSON.parse(String(chargeInit?.body))).not.toHaveProperty('amount')
    expect(charged).toEqual({ order: { ...order, status: 'em_analise' }, inFlight: true })
  })

  it('API fora do ar vira mensagem amigável', async () => {
    const fetcher = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch'))
    const api = createApiClient({ baseUrl: 'https://api.example', fetcher, store: memoryStore('tok') })

    await expect(api.options()).rejects.toThrow('O servidor está acordando ou fora do ar. Tente de novo em alguns segundos.')
  })
})

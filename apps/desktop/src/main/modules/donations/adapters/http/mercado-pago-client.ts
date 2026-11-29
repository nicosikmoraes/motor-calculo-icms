import type { CardCheckoutSubmission, DonationOption, DonationOrderSummary } from '@motor/contracts'
import type { ApiResponse } from '../../../accounts/adapters/http/api-session'
import { withApiAvailability } from '../../../accounts/adapters/http/api-availability'

const unavailable = 'Não foi possível concluir agora. Tente novamente mais tarde.'

type Session = { request(path: string, init: RequestInit): Promise<ApiResponse> }

function data(response: ApiResponse): unknown {
  const body = response.body
  return body && typeof body === 'object' && !Array.isArray(body) ? (body as { data?: unknown }).data : undefined
}

function orderOf(response: ApiResponse): DonationOrderSummary {
  const order = data(response) as DonationOrderSummary | undefined
  if (!order || typeof order.orderId !== 'string' || typeof order.status !== 'string') throw new Error(unavailable)
  return order
}

/**
 * Cliente da API do Mercado Pago no processo main (US13). O token JWT fica na sessão; o
 * cartão chega aqui já como token do gateway, e o valor nunca é enviado: a API cobra o do pedido.
 */
export function createMercadoPagoClient(session: Session) {
  return {
    options: () => withApiAvailability(async (): Promise<DonationOption[]> => {
      const response = await session.request('/donation-options', {})
      const options = data(response)
      if (response.status !== 200 || !Array.isArray(options)) throw new Error(unavailable)
      return options as DonationOption[]
    }),

    createOrder: (intent: string, optionId: string) => withApiAvailability(async () => {
      const response = await session.request('/donation-orders/mercadopago', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Donation-Intent': intent },
        body: JSON.stringify({ optionId }),
      })
      if (response.status === 404) throw new Error('Essa opção de apoio não está mais disponível.')
      if (response.status !== 200 && response.status !== 201) throw new Error(unavailable)
      return orderOf(response)
    }),

    getOrder: (orderId: string, intent: string) => withApiAvailability(async (): Promise<DonationOrderSummary | null> => {
      const response = await session.request(`/donation-orders/mercadopago/${encodeURIComponent(orderId)}`, {
        headers: { 'X-Donation-Intent': intent },
      })
      if (response.status === 404) return null
      if (response.status !== 200) throw new Error(unavailable)
      return orderOf(response)
    }),

    publicKey: () => withApiAvailability(async () => {
      const response = await session.request('/payments/mercadopago/configuration', {})
      const key = (data(response) as { publicKey?: unknown } | undefined)?.publicKey
      if (response.status !== 200 || typeof key !== 'string') throw new Error('O pagamento por cartão está indisponível agora.')
      return key
    }),

    chargeCard: (orderId: string, intent: string, operation: string, card: CardCheckoutSubmission) => withApiAvailability(async () => {
      const body: CardCheckoutSubmission = { token: card.token, payment_method_id: card.payment_method_id,
        ...(card.issuer_id ? { issuer_id: card.issuer_id } : {}), identification: { type: 'CPF', number: card.identification.number } }
      const response = await session.request(`/donation-orders/${encodeURIComponent(orderId)}/card-attempts`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Donation-Intent': intent, 'Idempotency-Key': operation },
        body: JSON.stringify(body),
      })
      if (response.status === 409) throw new Error('Este pedido já tem um pagamento em andamento ou concluído.')
      if (response.status === 404) throw new Error('Pedido não encontrado.')
      if (response.status === 400) throw new Error('Não foi possível ler os dados do cartão.')
      if (response.status !== 200 && response.status !== 202) throw new Error(unavailable)
      return { order: orderOf(response), inFlight: response.status === 202 }
    }),
  }
}

export type MercadoPagoClient = ReturnType<typeof createMercadoPagoClient>

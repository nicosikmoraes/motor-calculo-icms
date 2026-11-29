import type { CardCheckoutContext, CardCheckoutResult, CardCheckoutSubmission, DonationOrderSummary } from '@motor/contracts'
import type { MercadoPagoClient } from '../adapters/http/mercado-pago-client'

const invalidCard = 'Não foi possível ler os dados do cartão.'
const finished = 'Este pedido já tem um pagamento em andamento ou concluído.'

/** Lê, com rigor, o que veio da janela do checkout. Qualquer outro campo (inclusive um valor) é descartado. */
export function readCardSubmission(raw: unknown): CardCheckoutSubmission {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const identification = (input.identification && typeof input.identification === 'object' ? input.identification : {}) as Record<string, unknown>
  const issuer = input.issuer_id === undefined || input.issuer_id === null ? undefined : String(input.issuer_id)
  if (typeof input.token !== 'string' || !/^[A-Za-z0-9_-]{1,256}$/.test(input.token)
    || typeof input.payment_method_id !== 'string' || !/^[a-z]{2,20}$/.test(input.payment_method_id)
    || (issuer !== undefined && !/^[1-9]\d{0,8}$/.test(issuer))
    || identification.type !== 'CPF' || typeof identification.number !== 'string' || !/^\d{11}$/.test(identification.number)) {
    throw new Error(invalidCard)
  }
  return { token: input.token, payment_method_id: input.payment_method_id, ...(issuer ? { issuer_id: issuer } : {}),
    identification: { type: 'CPF', number: identification.number } }
}

function resultOf(order: DonationOrderSummary, inFlight: boolean): CardCheckoutResult {
  const attempt = order.attempts?.[0]?.status
  if (order.status === 'pago') return { state: 'pago', message: 'Pagamento aprovado. Obrigado pelo apoio!', done: true }
  if (order.status === 'em_analise') return { state: 'em_analise', message: 'Estamos confirmando o pagamento.', done: true }
  if (!inFlight && (attempt === 'recusada' || attempt === 'falha_na_criacao' || attempt === 'expirada')) {
    return { state: 'recusado', message: 'Pagamento recusado. Confira os dados ou tente outro cartão.', done: false }
  }
  // Não oferecer reenvio: o Brick geraria um token novo, que a API recusaria como outra operação.
  // A conciliação é pela consulta ao pedido, que procura a cobrança no gateway sem cobrar de novo.
  return { state: 'verificando', message: 'Ainda não tivemos a resposta do pagamento. Feche esta janela e atualize a situação: ele não será cobrado duas vezes.', done: true }
}

/**
 * Sessão de uma janela de checkout: guarda o pedido, a chave de intenção e a chave da operação.
 * - clique duplo: um envio por vez;
 * - resposta incerta: encerra o envio; a consulta ao pedido concilia com o gateway;
 * - recusa: a próxima tentativa (outro cartão) é outra operação, com chave nova.
 */
export function createCardCheckout(options: {
  client: Pick<MercadoPagoClient, 'getOrder' | 'publicKey' | 'chargeCard'>
  orderId: string
  intent: string
  email: string
  newOperationKey: () => string
}) {
  const { client, orderId, intent, email } = options
  let operation = options.newOperationKey()
  let sending = false
  let done = false

  return {
    async context(): Promise<CardCheckoutContext> {
      const [publicKey, order] = await Promise.all([client.publicKey(), client.getOrder(orderId, intent)])
      if (!order) throw new Error('Pedido não encontrado.')
      return { publicKey, email, amount: order.amount }
    },

    async submit(raw: unknown): Promise<CardCheckoutResult> {
      const card = readCardSubmission(raw)
      if (done) throw new Error(finished)
      if (sending) throw new Error('O pagamento já está sendo enviado.')
      sending = true
      try {
        const { order, inFlight } = await client.chargeCard(orderId, intent, operation, card)
        const result = resultOf(order, inFlight)
        if (result.done) done = true
        if (result.state === 'recusado') operation = options.newOperationKey()
        return result
      } finally {
        sending = false
      }
    },
  }
}

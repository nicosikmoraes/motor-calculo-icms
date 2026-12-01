// Mesma regra da tela do desktop (apps/desktop/src/renderer/concerns/donations): o que aparece é só o que a API respondeu.
import type { DonationOrderSummary } from '@motor/contracts'

export interface CardDonationView {
  tone: 'neutral' | 'success' | 'warning' | 'error'
  title: string
  detail: string
  /** Pode abrir o checkout (pedido aguardando pagamento, inclusive depois de uma recusa). */
  canPay: boolean
  /** O pedido terminou: a pessoa pode começar outra doação. */
  canStartNew: boolean
}

/** O que a tela mostra é só o que o servidor respondeu: ela nunca decide que algo foi pago. */
export function cardDonationView(order: DonationOrderSummary): CardDonationView {
  const attempt = order.attempts?.[0]?.status
  if (order.status === 'pago') {
    return { tone: 'success', title: 'Pago', detail: 'Pagamento confirmado pelo Mercado Pago. Obrigado pelo apoio!', canPay: false, canStartNew: true }
  }
  if (order.status === 'estornado') {
    return { tone: 'neutral', title: 'Estornado', detail: 'O pagamento foi estornado pelo Mercado Pago.', canPay: false, canStartNew: true }
  }
  // pendente = envio em andamento (ou interrompido): a API ainda pode estar falando com o gateway.
  if (order.status === 'em_analise' || attempt === 'indeterminada' || attempt === 'em_analise' || attempt === 'pendente') {
    return { tone: 'warning', title: 'Estamos confirmando o pagamento',
      detail: 'O Mercado Pago ainda está analisando. Atualize a situação em alguns instantes; não é preciso pagar de novo.', canPay: false, canStartNew: false }
  }
  if (attempt === 'recusada' || attempt === 'falha_na_criacao' || attempt === 'expirada') {
    return { tone: 'error', title: 'Pagamento recusado', detail: 'Nada foi cobrado. Você pode tentar de novo com outro cartão.', canPay: true, canStartNew: false }
  }
  return { tone: 'neutral', title: 'Aguardando pagamento', detail: 'Pague com cartão para concluir a doação.', canPay: true, canStartNew: false }
}

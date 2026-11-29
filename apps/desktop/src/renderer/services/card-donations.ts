import type { DonationOption, DonationOrderSummary } from '@motor/contracts'
import { desktopErrorMessage } from '../concerns/ipc/error-messages'
import { useAuthStore } from '../stores/auth'

/**
 * Camada de serviço do pagamento por cartão (US13). A tela escolhe uma opção pelo id; o valor
 * fica no servidor. O pedido em andamento é guardado por conta, para a tela retomá-lo ao voltar.
 */
type SavedOrder = { orderId: string; intent: string }

function storageKey(): string | null {
  const email = useAuthStore().session?.email
  return email ? `contabilinico.card-donation.v1:${email}` : null
}

function saved(): SavedOrder | null {
  const key = storageKey()
  if (!key) return null
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null') as SavedOrder | null
    return typeof value?.orderId === 'string' && typeof value.intent === 'string' ? value : null
  } catch { return null }
}

async function bridge<T>(call: () => Promise<T>, fallback: string): Promise<T> {
  try { return await call() } catch (cause) { throw new Error(desktopErrorMessage(cause, fallback)) }
}

export function listDonationOptions(): Promise<readonly DonationOption[]> {
  return bridge(() => window.desktopApi.listDonationOptions(), 'Não foi possível carregar as opções de apoio.')
}

export async function startCardDonation(optionId: string): Promise<DonationOrderSummary> {
  const intent = crypto.randomUUID()
  const order = await bridge(() => window.desktopApi.startCardDonation({ intent, optionId }), 'Não foi possível criar o pedido.')
  const key = storageKey()
  if (key) localStorage.setItem(key, JSON.stringify({ orderId: order.orderId, intent } satisfies SavedOrder))
  return order
}

export async function loadCardDonation(): Promise<DonationOrderSummary | null> {
  const current = saved()
  if (!current) return null
  const order = await bridge(() => window.desktopApi.getCardDonation(current), 'Não foi possível consultar o pedido.')
  if (!order) forgetCardDonation()
  return order
}

/** Abre a janela isolada do checkout; ao fechá-la, devolve a situação que o servidor tem. */
export async function payCardDonation(): Promise<DonationOrderSummary | null> {
  const current = saved()
  if (!current) return null
  return bridge(() => window.desktopApi.openCardCheckout(current), 'Não foi possível abrir o pagamento.')
}

export function forgetCardDonation(): void {
  const key = storageKey()
  if (key) localStorage.removeItem(key)
}

import type { CardCheckoutContext, CardCheckoutResult } from '@motor/contracts'

export interface CheckoutSession {
  context(): Promise<CardCheckoutContext>
  submit(raw: unknown): Promise<CardCheckoutResult>
}

/**
 * Amarra cada sessão de checkout à janela que a abriu (pelo id do webContents).
 * Os canais do checkout perguntam aqui quem está chamando: a janela principal, ou qualquer
 * outra, não tem sessão e é recusada.
 */
export function createCheckoutRegistry() {
  const sessions = new Map<number, CheckoutSession>()
  return {
    add(senderId: number, session: CheckoutSession) { sessions.set(senderId, session) },
    remove(senderId: number) { sessions.delete(senderId) },
    forSender(senderId: number): CheckoutSession {
      const session = sessions.get(senderId)
      if (!session) throw new Error('Esta janela não pode pagar pedidos.')
      return session
    },
  }
}

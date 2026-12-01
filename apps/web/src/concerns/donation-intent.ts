/**
 * Identidade de uma doação no navegador. A "intenção" amarra o pedido a esta tentativa de apoio e
 * a "operação" é a chave de idempotência da cobrança: se a rede cair e o envio repetir, a API
 * reconhece a mesma operação e não cobra duas vezes.
 */
export interface DonationIdentity { intent: string; orderId?: string }

export function donationIntentStore(email: string, storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null = safeLocalStorage()) {
  const key = `contabilinico.web.donation.v1:${email}`

  function read(): DonationIdentity | null {
    try {
      const value = JSON.parse(storage?.getItem(key) ?? 'null') as DonationIdentity | null
      return typeof value?.intent === 'string' && value.intent.length >= 16 ? value : null
    } catch { return null }
  }

  function save(value: DonationIdentity): DonationIdentity {
    try { storage?.setItem(key, JSON.stringify(value)) } catch { /* sem storage, vale só nesta visita */ }
    return value
  }

  return {
    current: (): DonationIdentity => read() ?? save({ intent: crypto.randomUUID() }),
    attachOrder: (orderId: string): DonationIdentity => save({ ...(read() ?? { intent: crypto.randomUUID() }), orderId }),
    startNew: (): DonationIdentity => save({ intent: crypto.randomUUID() }),
    newOperation: (): string => crypto.randomUUID(),
  }
}

function safeLocalStorage(): Storage | null {
  try { return globalThis.localStorage ?? null } catch { return null }
}

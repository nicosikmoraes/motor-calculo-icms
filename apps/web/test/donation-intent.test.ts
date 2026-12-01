import { describe, expect, it } from 'vitest'
import { donationIntentStore } from '../src/concerns/donation-intent'
import { cardDonationView } from '../src/concerns/card-donation-status'

function memoryStorage() {
  const map = new Map<string, string>()
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) }
}

describe('identidade da doação no navegador', () => {
  it('mantém a mesma intenção e o pedido entre recarregamentos da página', () => {
    const storage = memoryStorage()
    const first = donationIntentStore('a@b.com', storage).current()
    donationIntentStore('a@b.com', storage).attachOrder('pedido-1')

    expect(donationIntentStore('a@b.com', storage).current()).toEqual({ intent: first.intent, orderId: 'pedido-1' })
  })

  it('separa as doações por conta e recomeça quando pedido termina', () => {
    const storage = memoryStorage()
    const a = donationIntentStore('a@b.com', storage).current()
    const b = donationIntentStore('b@b.com', storage).current()
    expect(a.intent).not.toBe(b.intent)

    const next = donationIntentStore('a@b.com', storage).startNew()
    expect(next.intent).not.toBe(a.intent)
    expect(next.orderId).toBeUndefined()
  })
})

describe('situação do pedido mostrada na landing', () => {
  const base = { orderId: 'o1', amount: '10.00', currency: 'BRL' as const }

  it('só diz "Pago" quando a API diz pago (confirmado pelo webhook)', () => {
    expect(cardDonationView({ ...base, status: 'pago' }).title).toBe('Pago')
    expect(cardDonationView({ ...base, status: 'pendente' }).canPay).toBe(true)
  })

  it('em análise não deixa pagar de novo', () => {
    const view = cardDonationView({ ...base, status: 'em_analise' })
    expect(view.canPay).toBe(false)
    expect(view.tone).toBe('warning')
  })
})

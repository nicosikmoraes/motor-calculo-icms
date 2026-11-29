import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DesktopApi, DonationOrderSummary } from '@motor/contracts'
import { createPinia, setActivePinia } from 'pinia'
import { useAuthStore } from '../src/renderer/stores/auth'
import { forgetCardDonation, loadCardDonation, payCardDonation, startCardDonation } from '../src/renderer/services/card-donations'
import { cardDonationView } from '../src/renderer/concerns/donations/card-donation-status'

const store = new Map<string, string>()
const orderId = '00000000-0000-4000-8000-000000000001'
const order = (status: string, attempt?: string): DonationOrderSummary => ({ orderId, amount: '25.00', currency: 'BRL', status,
  attempts: attempt ? [{ paymentId: 'p', status: attempt }] : [] })
const api = { startCardDonation: vi.fn(), getCardDonation: vi.fn(), openCardCheckout: vi.fn() } as unknown as DesktopApi

beforeEach(() => {
  setActivePinia(createPinia())
  useAuthStore().session = { email: 'ana@example.test', role: 'SUPPORTER' }
  store.clear()
  vi.clearAllMocks()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value) },
    removeItem: (key: string) => { store.delete(key) },
  })
  vi.stubGlobal('window', { desktopApi: api })
  vi.stubGlobal('crypto', { randomUUID: vi.fn().mockReturnValue('intencao-gerada-1234567890') })
})
afterEach(() => vi.unstubAllGlobals())

describe('serviço do pedido por cartão (renderer)', () => {
  it('inicia pelo id da opção, guarda o pedido desta conta e abre o checkout com ele', async () => {
    vi.mocked(api.startCardDonation).mockResolvedValue(order('pendente'))
    vi.mocked(api.openCardCheckout).mockResolvedValue(order('pago', 'paga'))

    await startCardDonation('opcao-25')
    expect(api.startCardDonation).toHaveBeenCalledWith({ intent: 'intencao-gerada-1234567890', optionId: 'opcao-25' })
    expect(JSON.parse(store.get('contabilinico.card-donation.v1:ana@example.test')!)).toEqual({ orderId, intent: 'intencao-gerada-1234567890' })

    await expect(payCardDonation()).resolves.toMatchObject({ status: 'pago' })
    expect(api.openCardCheckout).toHaveBeenCalledWith({ orderId, intent: 'intencao-gerada-1234567890' })
  })

  it('ao voltar à tela retoma o pedido desta conta; se ele não existe mais, esquece', async () => {
    store.set('contabilinico.card-donation.v1:ana@example.test', JSON.stringify({ orderId, intent: 'intencao-gerada-1234567890' }))
    vi.mocked(api.getCardDonation).mockResolvedValueOnce(order('em_analise', 'em_analise')).mockResolvedValueOnce(null)
    await expect(loadCardDonation()).resolves.toMatchObject({ status: 'em_analise' })
    await expect(loadCardDonation()).resolves.toBeNull()
    expect(store.has('contabilinico.card-donation.v1:ana@example.test')).toBe(false)
  })

  it('outra conta na mesma máquina não vê o pedido da primeira', async () => {
    store.set('contabilinico.card-donation.v1:ana@example.test', JSON.stringify({ orderId, intent: 'intencao-gerada-1234567890' }))
    useAuthStore().session = { email: 'bia@example.test', role: 'SUPPORTER' }
    await expect(loadCardDonation()).resolves.toBeNull()
    expect(api.getCardDonation).not.toHaveBeenCalled()
  })

  it('fazer nova doação esquece o pedido concluído', () => {
    store.set('contabilinico.card-donation.v1:ana@example.test', JSON.stringify({ orderId, intent: 'x'.repeat(20) }))
    forgetCardDonation()
    expect(store.size).toBe(0)
  })
})

describe('o que a tela mostra para cada situação (CA4 a CA6)', () => {
  it.each([
    [order('pendente'), { tone: 'neutral', title: 'Aguardando pagamento', canPay: true, canStartNew: false }],
    [order('pendente', 'recusada'), { tone: 'error', title: 'Pagamento recusado', canPay: true, canStartNew: false }],
    [order('pendente', 'indeterminada'), { tone: 'warning', title: 'Estamos confirmando o pagamento', canPay: false, canStartNew: false }],
    [order('pendente', 'pendente'), { tone: 'warning', title: 'Estamos confirmando o pagamento', canPay: false, canStartNew: false }],
    [order('pendente', 'expirada'), { tone: 'error', title: 'Pagamento recusado', canPay: true, canStartNew: false }],
    [order('em_analise', 'em_analise'), { tone: 'warning', title: 'Estamos confirmando o pagamento', canPay: false, canStartNew: false }],
    [order('pago', 'paga'), { tone: 'success', title: 'Pago', canPay: false, canStartNew: true }],
    [order('estornado', 'estornada'), { tone: 'neutral', title: 'Estornado', canPay: false, canStartNew: true }],
  ])('%#', (input, expected) => {
    expect(cardDonationView(input)).toMatchObject(expected)
  })
})

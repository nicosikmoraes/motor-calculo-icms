import { describe, expect, it, vi } from 'vitest'
import { createCardCheckout } from '../src/main/modules/donations/application/card-checkout'

const orderId = '00000000-0000-4000-8000-000000000001'
const card = { token: 'tok_123', payment_method_id: 'visa', issuer_id: '310', identification: { type: 'CPF', number: '12345678909' } }
const order = (status: string, attempt = status) => ({ orderId, amount: '25.00', currency: 'BRL' as const, status, attempts: [{ paymentId: 'p', status: attempt }] })

function setup() {
  const client = {
    getOrder: vi.fn(async () => order('pendente', 'pendente')),
    publicKey: vi.fn(async () => 'TEST-public'),
    chargeCard: vi.fn(async () => ({ order: order('pago', 'paga'), inFlight: false })),
  }
  let key = 0
  const checkout = createCardCheckout({ client, orderId, intent: 'intencao-1234567890', email: 'ana@example.test', newOperationKey: () => `operacao-${++key}-abcdefghijk` })
  return { client, checkout }
}

describe('sessão de checkout do cartão (janela isolada)', () => {
  it('entrega à janela só o necessário para o formulário: Public Key, e-mail da conta e valor para exibir', async () => {
    const { checkout } = setup()
    await expect(checkout.context()).resolves.toEqual({ publicKey: 'TEST-public', email: 'ana@example.test', amount: '25.00' })
  })

  it('valida o que a janela manda e repassa só os campos do cartão', async () => {
    const { checkout, client } = setup()
    await expect(checkout.submit({ ...card, token: '' })).rejects.toThrow('Não foi possível ler os dados do cartão.')
    await expect(checkout.submit({ ...card, identification: { type: 'CPF', number: '123' } })).rejects.toThrow('Não foi possível ler os dados do cartão.')
    await checkout.submit({ ...card, transaction_amount: 0.01, payer: { email: 'outro@example.test' } })
    expect(client.chargeCard).toHaveBeenCalledWith(orderId, 'intencao-1234567890', 'operacao-1-abcdefghijk', card)
  })

  it('clique duplo: o segundo envio enquanto o primeiro está aberto não chama a API', async () => {
    const { checkout, client } = setup()
    let release!: () => void
    client.chargeCard.mockImplementationOnce(() => new Promise((resolve) => { release = () => resolve({ order: order('pago', 'paga'), inFlight: false }) }))
    const first = checkout.submit(card)
    await expect(checkout.submit(card)).rejects.toThrow('O pagamento já está sendo enviado.')
    release()
    await expect(first).resolves.toMatchObject({ state: 'pago' })
    expect(client.chargeCard).toHaveBeenCalledTimes(1)
  })

  it('resposta incerta encerra o envio nesta janela: o Brick geraria outro token, e a conciliação é pela consulta', async () => {
    const { checkout, client } = setup()
    client.chargeCard.mockResolvedValueOnce({ order: order('pendente', 'indeterminada'), inFlight: true })
    await expect(checkout.submit(card)).resolves.toMatchObject({ state: 'verificando', done: true,
      message: expect.stringContaining('Feche esta janela e atualize a situação') })
    await expect(checkout.submit({ ...card, token: 'tok_novo_do_brick' })).rejects.toThrow('Este pedido já tem um pagamento em andamento ou concluído.')
    expect(client.chargeCard).toHaveBeenCalledTimes(1)
  })

  it('recusa: a próxima tentativa (outro cartão) usa uma chave NOVA', async () => {
    const { checkout, client } = setup()
    client.chargeCard.mockResolvedValueOnce({ order: order('pendente', 'recusada'), inFlight: false })
    await expect(checkout.submit(card)).resolves.toMatchObject({ state: 'recusado', done: false })
    await checkout.submit({ ...card, token: 'tok_456' })
    expect(client.chargeCard.mock.calls.map((call) => call[2])).toEqual(['operacao-1-abcdefghijk', 'operacao-2-abcdefghijk'])
  })

  it('pago ou em análise encerra o checkout: um novo envio não chama a API', async () => {
    const { checkout, client } = setup()
    client.chargeCard.mockResolvedValueOnce({ order: order('em_analise', 'em_analise'), inFlight: false })
    await expect(checkout.submit(card)).resolves.toMatchObject({ state: 'em_analise', done: true, message: 'Estamos confirmando o pagamento.' })
    await expect(checkout.submit(card)).rejects.toThrow('Este pedido já tem um pagamento em andamento ou concluído.')
    expect(client.chargeCard).toHaveBeenCalledTimes(1)
  })
})

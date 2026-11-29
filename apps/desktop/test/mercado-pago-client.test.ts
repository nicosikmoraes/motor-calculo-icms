import { describe, expect, it, vi } from 'vitest'
import { createMercadoPagoClient } from '../src/main/modules/donations/adapters/http/mercado-pago-client'

const order = { orderId: '00000000-0000-4000-8000-000000000001', amount: '25.00', currency: 'BRL', status: 'pendente', attempts: [] }
const card = { token: 'tok_123', payment_method_id: 'visa', issuer_id: '310', identification: { type: 'CPF' as const, number: '12345678909' } }

function fakeSession(...replies: Array<{ status: number; body?: unknown }>) {
  const calls: Array<{ path: string; init: RequestInit }> = []
  const request = vi.fn(async (path: string, init: RequestInit) => {
    calls.push({ path, init })
    const reply = replies.shift()
    if (!reply) throw new Error('resposta não configurada')
    return { status: reply.status, body: reply.body ?? null }
  })
  return { session: { request }, calls }
}

describe('cliente Mercado Pago do processo main', () => {
  it('lista as opções de apoio que vêm em data', async () => {
    const { session } = fakeSession({ status: 200, body: { data: [{ id: 'opcao-1', amount: '10.00', currency: 'BRL' }] } })
    await expect(createMercadoPagoClient(session).options()).resolves.toEqual([{ id: 'opcao-1', amount: '10.00', currency: 'BRL' }])
  })

  it('cria o pedido mandando só a opção (nunca um valor), com a chave de intenção', async () => {
    const { session, calls } = fakeSession({ status: 201, body: { data: order } })
    await expect(createMercadoPagoClient(session).createOrder('intencao-1234567890', 'opcao-1')).resolves.toEqual(order)
    expect(calls[0].path).toBe('/donation-orders/mercadopago')
    expect(calls[0].init.method).toBe('POST')
    expect(new Headers(calls[0].init.headers).get('X-Donation-Intent')).toBe('intencao-1234567890')
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ optionId: 'opcao-1' })
  })

  it('opção indisponível vira mensagem para a pessoa', async () => {
    const { session } = fakeSession({ status: 404, body: { error: { statusCode: 404, message: 'x' } } })
    await expect(createMercadoPagoClient(session).createOrder('intencao-1234567890', 'opcao-x')).rejects.toThrow('Essa opção de apoio não está mais disponível.')
  })

  it('consulta o pedido; 404 vira null', async () => {
    const { session, calls } = fakeSession({ status: 200, body: { data: order } }, { status: 404 })
    const client = createMercadoPagoClient(session)
    await expect(client.getOrder(order.orderId, 'intencao-1234567890')).resolves.toEqual(order)
    await expect(client.getOrder(order.orderId, 'intencao-1234567890')).resolves.toBeNull()
    expect(calls[0].path).toBe(`/donation-orders/mercadopago/${order.orderId}`)
  })

  it('lê a Public Key da API; sem sandbox configurado, explica', async () => {
    const { session } = fakeSession({ status: 200, body: { data: { publicKey: 'TEST-public' } } }, { status: 503 })
    const client = createMercadoPagoClient(session)
    await expect(client.publicKey()).resolves.toBe('TEST-public')
    await expect(client.publicKey()).rejects.toThrow('O pagamento por cartão está indisponível agora.')
  })

  it('cobra mandando só os campos do cartão: o transaction_amount da tela é descartado', async () => {
    const { session, calls } = fakeSession({ status: 200, body: { data: { ...order, status: 'pago' } } })
    const result = await createMercadoPagoClient(session).chargeCard(order.orderId, 'intencao-1234567890', 'operacao-1234567890',
      { ...card, transaction_amount: 0.01 } as never)
    expect(result).toEqual({ order: { ...order, status: 'pago' }, inFlight: false })
    expect(calls[0].path).toBe(`/donation-orders/${order.orderId}/card-attempts`)
    const headers = new Headers(calls[0].init.headers)
    expect([headers.get('X-Donation-Intent'), headers.get('Idempotency-Key')]).toEqual(['intencao-1234567890', 'operacao-1234567890'])
    expect(JSON.parse(String(calls[0].init.body))).toEqual(card)
  })

  it('202 é pagamento em verificação; 409 é pagamento já em andamento', async () => {
    const { session } = fakeSession({ status: 202, body: { data: order } }, { status: 409, body: { error: { statusCode: 409, message: 'x' } } })
    const client = createMercadoPagoClient(session)
    await expect(client.chargeCard(order.orderId, 'intencao-1234567890', 'operacao-1234567890', card)).resolves.toEqual({ order, inFlight: true })
    await expect(client.chargeCard(order.orderId, 'intencao-1234567890', 'operacao-1234567891', card))
      .rejects.toThrow('Este pedido já tem um pagamento em andamento ou concluído.')
  })
})

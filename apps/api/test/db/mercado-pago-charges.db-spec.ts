import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { PrismaMercadoPagoPaymentRepository } from '../../src/donations/adapters/prisma/prisma-mercado-pago-payment-repository.js';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { authorization, testToken } from '../support/auth.js';
import { createDbUser, deleteDbUsers } from '../support/db-users.js';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('Defina DATABASE_URL para o PostgreSQL descartável antes de executar test:db.');

const card = {
  token: 'token-ficticio-cartao', payment_method_id: 'visa', issuer_id: '310',
  identification: { type: 'CPF', number: '12345678909' },
};
type ChargeRequest = { external_reference: string; metadata: { donation_payment_id: string }; transaction_amount: number };
const providerResponse = (body: ChargeRequest, status: string, id: number, changes: object = {}) => ({
  id, status, transaction_amount: body.transaction_amount, currency_id: 'BRL', live_mode: false,
  external_reference: body.external_reference, metadata: body.metadata, ...changes,
});

describe('Cobranças Mercado Pago via HTTP e PostgreSQL', () => {
  const pool = new Pool({ connectionString, connectionTimeoutMillis: 3000 });
  let app: INestApplication<Server>;
  let owner: Awaited<ReturnType<typeof createDbUser>>;
  let admin: Awaited<ReturnType<typeof createDbUser>>;
  let optionId: string;
  const transport = vi.spyOn(globalThis, 'fetch');

  beforeAll(async () => {
    owner = await createDbUser(pool);
    admin = await createDbUser(pool, 'ADMIN');
    const { rows: [option] } = await pool.query('SELECT id FROM donation_options WHERE amount = 25.00');
    optionId = option.id;
    vi.stubEnv('PAGAMENTO_ACCESS_TOKEN', 'TEST-fake_access');
    vi.stubEnv('PAGAMENTO_PUBLIC_KEY', 'TEST-fake_public');
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    await app.init();
  });

  beforeEach(() => {
    transport.mockReset().mockRejectedValue(new Error('Requisição externa não planejada'));
  });
  afterAll(async () => {
    try {
      if (app) {
        await app.get(PrismaClient).$disconnect();
        await app.close();
      }
      const userIds = [owner?.id, admin?.id].filter(Boolean);
      const orderFilter = 'SELECT id FROM donation_orders WHERE user_id = ANY($1::uuid[])';
      for (const table of ['donation_opening_reservations', 'payment_events', 'donation_operations', 'payments']) {
        await pool.query(`DELETE FROM ${table} WHERE order_id IN (${orderFilter})`, [userIds]);
      }
      await pool.query('DELETE FROM donation_orders WHERE user_id = ANY($1::uuid[])', [userIds]);
      await deleteDbUsers(pool, userIds);
    } finally {
      await pool.end();
      transport.mockRestore();
      vi.unstubAllEnvs();
    }
  });

  const http = () => request(app.getHttpServer());
  const ownerAuth = () => authorization(testToken({ sub: owner.id }));
  async function newOrder() {
    const intent = randomUUID();
    const { body } = await http().post('/donation-orders/mercadopago').set(ownerAuth())
      .set('X-Donation-Intent', intent).send({ optionId }).expect(201);
    return { orderId: body.data.orderId as string, intent };
  }
  type Order = Awaited<ReturnType<typeof newOrder>>;
  const charge = ({ orderId, intent }: Order, operation = randomUUID(), payload: object = card) => http()
    .post(`/donation-orders/${orderId}/card-attempts`).set(ownerAuth()).set('X-Donation-Intent', intent)
    .set('Idempotency-Key', operation).send(payload);
  const inspect = ({ orderId, intent }: Order) => http().get(`/donation-orders/mercadopago/${orderId}`)
    .set(ownerAuth()).set('X-Donation-Intent', intent);

  it('expõe só a chave pública e protege configuração e tentativa por sessão e dono', async () => {
    const path = '/payments/mercadopago/configuration';
    await http().get(path).expect(401);
    await http().get(path).set(ownerAuth()).expect(200, { data: { publicKey: 'TEST-fake_public' } });
    const { orderId, intent } = await newOrder();
    const attemptPath = `/donation-orders/${orderId}/card-attempts`;
    await http().post(attemptPath).send(card).expect(401);
    await http().post(attemptPath).set(authorization(testToken({ sub: admin.id, role: 'ADMIN' })))
      .set('X-Donation-Intent', intent).set('Idempotency-Key', randomUUID()).send(card).expect(404);
    await charge({ orderId, intent }, randomUUID(), { ...card, payer: { email: 'outro@example.test' } }).expect(400);
    expect(transport).not.toHaveBeenCalled();
  });

  it('persiste a tentativa antes de cobrar e confirma uma vez sob concorrência', async () => {
    const order = await newOrder();
    const operation = randomUUID();
    let enter!: () => void;
    let release!: () => void;
    const entered = new Promise<void>((resolve) => { enter = resolve; });
    const world = new Promise<void>((resolve) => { release = resolve; });
    transport.mockImplementationOnce(async (url, init) => {
      enter();
      await world;
      const body = JSON.parse(String(init?.body));
      expect(String(url)).toBe('https://api.mercadopago.com/v1/payments');
      expect(new Headers(init?.headers).get('authorization')).toBe('Bearer TEST-fake_access');
      expect(body).toMatchObject({ transaction_amount: 25, installments: 1, token: card.token, payment_method_id: 'visa',
        issuer_id: 310, payer: { email: owner.email, identification: card.identification }, external_reference: order.orderId });
      const { rows } = await pool.query('SELECT id, status FROM payments WHERE order_id = $1', [order.orderId]);
      expect(rows).toEqual([{ id: body.metadata.donation_payment_id, status: 'pendente' }]);
      expect(new Headers(init?.headers).get('x-idempotency-key')).toBe(rows[0].id);
      return Response.json(providerResponse(body, 'approved', 60141001), { status: 201 });
    });
    const first = charge(order, operation, { ...card, transaction_amount: 0.5 }).then((response) => response);
    const arrival = await Promise.race([entered.then(() => 'gateway'), first.then((r) => r.status)]);
    expect(arrival).toBe('gateway');
    try {
      await charge(order, operation).expect(202);
      await charge(order).expect(409);
      await charge(order, operation, { ...card, token: 'token-diferente' }).expect(409);
    } finally { release(); }
    const { status, body } = await first;
    expect(status).toBe(200);
    expect(body.data).toMatchObject({ status: 'pago', amount: '25.00', attempts: [{ status: 'paga' }] });
    await charge(order, operation).expect(200, body);
    await charge(order).expect(409);
    expect(transport).toHaveBeenCalledTimes(1);
    const { rows } = await pool.query(`SELECT p.mercado_pago_id, p.stripe_idempotency_key, p.checkout_parameters,
      o.fingerprint, (SELECT count(*)::int FROM payment_events e WHERE e.payment_id = p.id AND to_status = 'paga') AS confirmations
      FROM payments p JOIN donation_operations o ON p.id = o.payment_id WHERE p.order_id = $1`, [order.orderId]);
    expect(rows).toEqual([{ mercado_pago_id: '60141001', stripe_idempotency_key: null, checkout_parameters: null,
      fingerprint: expect.stringMatching(/^[a-f0-9]{64}$/), confirmations: 1 }]);
    for (const secret of [card.token, card.identification.number, 'TEST-fake_access']) {
      expect(JSON.stringify({ body, rows })).not.toContain(secret);
    }
  });

  it('conserva a recusa e abre outra tentativa, mantendo o pedido em análise sem cobrar novamente', async () => {
    const order = await newOrder();
    transport.mockImplementationOnce(async (_url, init) => Response.json(providerResponse(
      JSON.parse(String(init?.body)), 'rejected', 60141002,
    ))).mockImplementationOnce(async (_url, init) => Response.json(providerResponse(
      JSON.parse(String(init?.body)), 'in_process', 60141003,
    )));
    const refused = await charge(order).expect(200);
    expect(refused.body.data).toMatchObject({ status: 'pendente', attempts: [{ status: 'recusada' }] });
    const pending = await charge(order, randomUUID(), { ...card, token: 'token-segunda-tentativa' }).expect(200);
    expect(pending.body.data.status).toBe('em_analise');
    expect(pending.body.data.attempts).toEqual(expect.arrayContaining([
      expect.objectContaining({ status: 'em_analise' }), expect.objectContaining({ status: 'recusada' }),
    ]));
    expect(new Headers(transport.mock.calls[0][1]?.headers).get('x-idempotency-key'))
      .not.toBe(new Headers(transport.mock.calls[1][1]?.headers).get('x-idempotency-key'));
    await charge(order).expect(409);
    await inspect(order).expect(200, pending.body);
    expect(transport).toHaveBeenCalledTimes(2);
  });

  it('reconcilia por HTTPS uma cobrança cuja resposta se perdeu, sem enviar outro POST', async () => {
    const order = await newOrder();
    let approved: ReturnType<typeof providerResponse>;
    transport.mockImplementationOnce(async (_url, init) => {
      approved = providerResponse(JSON.parse(String(init?.body)), 'approved', 60141004);
      throw new Error('Resposta perdida');
    }).mockImplementationOnce(async (url) => {
      const search = new URL(String(url));
      expect(search.pathname).toBe('/v1/payments/search');
      expect(search.searchParams.get('external_reference')).toBe(order.orderId);
      return Response.json({ results: [approved], paging: { total: 1 } });
    }).mockImplementationOnce(async (url) => {
      expect(String(url)).toBe('https://api.mercadopago.com/v1/payments/60141004');
      return Response.json(approved);
    });
    const uncertain = await charge(order).expect(202);
    expect(uncertain.body.data).toMatchObject({ status: 'pendente', attempts: [{ status: 'indeterminada' }] });
    await charge(order).expect(409);
    const recovered = await inspect(order).expect(200);
    expect(recovered.body.data).toMatchObject({ status: 'pago', attempts: [{ status: 'paga' }] });
    expect(transport.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1);
  });

  it('reenvia somente a operação original com o mesmo corpo e a mesma chave se a busca estiver vazia', async () => {
    const order = await newOrder();
    const operation = randomUUID();
    transport.mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValueOnce(Response.json({ results: [], paging: { total: 0 } }))
      .mockImplementationOnce(async (_url, init) => Response.json(providerResponse(
        JSON.parse(String(init?.body)), 'approved', 60141005,
      )));
    await charge(order, operation).expect(202);
    await charge(order, operation, { ...card, token: 'token-diferente' }).expect(409);
    await charge(order, operation).expect(200);
    const posts = transport.mock.calls.filter(([, init]) => init?.method === 'POST');
    expect(posts).toHaveLength(2);
    expect(posts[0][1]?.body).toBe(posts[1][1]?.body);
    expect(new Headers(posts[0][1]?.headers).get('x-idempotency-key')).toBe(new Headers(posts[1][1]?.headers).get('x-idempotency-key'));
  });

  it('mantém a tentativa incerta se o gateway devolver valor ou ambiente divergente', async () => {
    for (const [index, mismatch] of [{ transaction_amount: 0.5 }, { live_mode: true }].entries()) {
      const order = await newOrder();
      transport.mockImplementationOnce(async (_url, init) => Response.json(providerResponse(
        JSON.parse(String(init?.body)), 'approved', 60141006 + index, mismatch,
      )));
      const unknown = await charge(order).expect(202);
      expect(unknown.body.data).toMatchObject({ status: 'pendente', attempts: [{ status: 'indeterminada' }] });
      const { rows } = await pool.query('SELECT mercado_pago_id FROM payments WHERE order_id = $1', [order.orderId]);
      expect(rows).toEqual([{ mercado_pago_id: null }]);
    }
  });

  it('bloqueia reenvio fora da janela de segurança da operação', async () => {
    const order = await newOrder();
    const operation = randomUUID();
    transport.mockRejectedValueOnce(new Error('timeout'));
    await charge(order, operation).expect(202);
    await pool.query("UPDATE payments SET first_sent_at = first_sent_at - INTERVAL '11 minutes' WHERE order_id = $1", [order.orderId]);
    await charge(order, operation).expect(202);
    await charge(order).expect(409);
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it('libera nova tentativa por cartão inválido na primeira chamada, mas não após perda de resposta', async () => {
    const invalidCard = () => Response.json({ cause: [{ code: 2006, description: card.token }] }, { status: 400 });
    const order = await newOrder();
    transport.mockResolvedValueOnce(invalidCard());
    const invalid = await charge(order).expect(200);
    expect(invalid.body.data).toMatchObject({ status: 'pendente', attempts: [{ status: 'falha_na_criacao', reason: 'CARTAO_INVALIDO' }] });
    expect(JSON.stringify(invalid.body)).not.toContain(card.token);

    const operation = randomUUID();
    transport.mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValueOnce(Response.json({ results: [], paging: { total: 0 } }))
      .mockResolvedValueOnce(invalidCard());
    await charge(order, operation).expect(202);
    await charge(order, operation).expect(202);
    await charge(order).expect(409);
  });

  it('aplica confirmação e estorno uma vez e ignora estados atrasados na mesma tentativa', async () => {
    const order = await newOrder();
    transport.mockImplementationOnce(async (_url, init) => Response.json(providerResponse(
      JSON.parse(String(init?.body)), 'pending', 60141008,
    )));
    const pending = await charge(order).expect(200);
    const paymentId = pending.body.data.attempts[0].paymentId as string;
    const repository = new PrismaMercadoPagoPaymentRepository(app.get(PrismaClient));
    const approved = { id: '60141008', orderId: order.orderId, paymentId, status: 'approved', amountInCents: '2500',
      refundedInCents: null, currency: 'BRL', liveMode: false };
    await expect(Promise.all([repository.applyPayment(approved, 'gateway'), repository.applyPayment(approved, 'webhook')]))
      .resolves.toEqual([true, true]);
    await repository.applyPayment({ ...approved, status: 'in_process' }, 'gateway');
    await repository.applyPayment({ ...approved, status: 'refunded', refundedInCents: '1000' }, 'webhook');
    expect((await inspect(order).expect(200)).body.data.status).toBe('pago');

    const refunded = { ...approved, status: 'refunded', refundedInCents: '2500' };
    await Promise.all([repository.applyPayment(refunded, 'gateway'), repository.applyPayment(refunded, 'webhook')]);
    await repository.applyPayment(approved, 'gateway');
    const { body } = await inspect(order).expect(200);
    expect(body.data).toMatchObject({ status: 'estornado', attempts: [{ paymentId, status: 'estornada' }] });
    expect(body.data.events.map((event: { status: string }) => event.status).sort()).toEqual(['em_analise', 'estornada', 'paga']);
  });

  it('impede que duas tentativas usem o mesmo ID do gateway', async () => {
    const first = await newOrder();
    const second = await newOrder();
    transport.mockImplementation(async (_url, init) => Response.json(providerResponse(
      JSON.parse(String(init?.body)), 'approved', 60141009,
    )));
    const results = await Promise.all([charge(first), charge(second)]);
    expect(results.map((result) => result.status).sort()).toEqual([200, 202]);
    const { rows } = await pool.query('SELECT status FROM payments WHERE mercado_pago_id = $1', ['60141009']);
    expect(rows).toEqual([{ status: 'paga' }]);
  });

  it('resultado incerto sem cobrança encontrada depois da janela de reenvio destrava o pedido (nada foi cobrado)', async () => {
    const order = await newOrder();
    transport.mockRejectedValueOnce(new Error('conexão recusada antes de chegar ao gateway'));
    await charge(order).expect(202);
    // Simula a passagem do tempo: a tentativa foi enviada há 20 minutos.
    await pool.query(`UPDATE payments SET first_sent_at = first_sent_at - interval '20 minutes', updated_at = updated_at - interval '20 minutes'
      WHERE order_id = $1::uuid`, [order.orderId]);
    transport.mockResolvedValueOnce(Response.json({ results: [], paging: { total: 0 } }));
    const unlocked = await inspect(order).expect(200);
    expect(unlocked.body.data).toMatchObject({ status: 'pendente', attempts: [{ status: 'expirada', reason: 'COBRANCA_NAO_ENCONTRADA' }] });

    transport.mockImplementationOnce(async (_url, init) => Response.json(providerResponse(JSON.parse(String(init?.body)), 'approved', 60141099)));
    const paid = await charge(order, randomUUID(), { ...card, token: 'token-nova-tentativa' }).expect(200);
    expect(paid.body.data.status).toBe('pago');
  });
});


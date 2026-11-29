import 'dotenv/config';
import { createHmac, randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { authorization, testToken } from '../support/auth.js';
import { createDbUser, deleteDbUsers } from '../support/db-users.js';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('Defina DATABASE_URL para o PostgreSQL descartável antes de executar test:db.');

// O do CI (ci.yml) quando existir; senão, um descartável. Nunca o de produção.
const webhookSecret = process.env.PAGAMENTO_WEBHOOK_SECRET || 'segredo-do-webhook-de-teste';
const card = {
  token: 'token-ficticio-cartao', payment_method_id: 'visa', issuer_id: '310',
  identification: { type: 'CPF', number: '12345678909' },
};
type ChargeRequest = { external_reference: string; metadata: { donation_payment_id: string }; transaction_amount: number };
type GatewayPayment = ReturnType<typeof gatewayPayment>;
const gatewayPayment = (body: ChargeRequest, status: string, id: number, changes: object = {}) => ({
  id, status, transaction_amount: body.transaction_amount, currency_id: 'BRL', live_mode: false,
  external_reference: body.external_reference, metadata: body.metadata, ...changes,
});

/** Faz o papel do Mercado Pago: monta o manifesto e assina com o segredo do webhook. */
function sign(dataId: string, requestId: string, secret = webhookSecret): string {
  const ts = String(Date.now());
  const v1 = createHmac('sha256', secret).update(`id:${dataId};request-id:${requestId};ts:${ts};`).digest('hex');
  return `ts=${ts},v1=${v1}`;
}

describe('Webhook do Mercado Pago (US13, CA6 a CA10)', () => {
  const pool = new Pool({ connectionString, connectionTimeoutMillis: 3000 });
  let app: INestApplication<Server>;
  let owner: Awaited<ReturnType<typeof createDbUser>>;
  let optionId: string;
  const transport = vi.spyOn(globalThis, 'fetch');

  beforeAll(async () => {
    owner = await createDbUser(pool);
    const { rows: [option] } = await pool.query('SELECT id FROM donation_options WHERE amount = 25.00');
    optionId = option.id;
    vi.stubEnv('PAGAMENTO_ACCESS_TOKEN', 'TEST-fake_access');
    vi.stubEnv('PAGAMENTO_PUBLIC_KEY', 'TEST-fake_public');
    vi.stubEnv('PAGAMENTO_WEBHOOK_SECRET', webhookSecret);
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
      const orderFilter = 'SELECT id FROM donation_orders WHERE user_id = $1::uuid';
      for (const table of ['donation_opening_reservations', 'payment_events', 'donation_operations', 'payments']) {
        await pool.query(`DELETE FROM ${table} WHERE order_id IN (${orderFilter})`, [owner.id]);
      }
      await pool.query('DELETE FROM donation_orders WHERE user_id = $1::uuid', [owner.id]);
      await deleteDbUsers(pool, [owner.id].filter(Boolean));
    } finally {
      await pool.end();
      transport.mockRestore();
      vi.unstubAllEnvs();
    }
  });

  const http = () => request(app.getHttpServer());
  const ownerAuth = () => authorization(testToken({ sub: owner.id }));

  /** Cria um pedido e o deixa em análise pela resposta da cobrança (o cartão CONT do sandbox). */
  async function orderInAnalysis(gatewayId: number): Promise<{ orderId: string; intent: string; payment: GatewayPayment }> {
    const intent = randomUUID();
    const { body } = await http().post('/donation-orders/mercadopago').set(ownerAuth())
      .set('X-Donation-Intent', intent).send({ optionId }).expect(201);
    const orderId = body.data.orderId as string;
    let payment!: GatewayPayment;
    transport.mockImplementationOnce(async (_url, init) => {
      payment = gatewayPayment(JSON.parse(String(init?.body)), 'in_process', gatewayId);
      return Response.json(payment, { status: 201 });
    });
    const charged = await http().post(`/donation-orders/${orderId}/card-attempts`).set(ownerAuth())
      .set('X-Donation-Intent', intent).set('Idempotency-Key', randomUUID()).send(card).expect(200);
    expect(charged.body.data.status).toBe('em_analise');
    transport.mockReset().mockRejectedValue(new Error('Requisição externa não planejada'));
    return { orderId, intent, payment };
  }

  /** O gateway responde à consulta GET /v1/payments/{id} com este pagamento. */
  function gatewayAnswers(payment: GatewayPayment) {
    transport.mockImplementation(async (url) => {
      expect(String(url)).toBe(`https://api.mercadopago.com/v1/payments/${payment.id}`);
      return Response.json(payment);
    });
  }

  const notify = (dataId: string, signature?: string, requestId = randomUUID()) => {
    const call = http().post(`/webhooks/mercadopago?data.id=${dataId}&type=payment`).set('x-request-id', requestId)
      .send({ type: 'payment', action: 'payment.updated', data: { id: dataId } });
    return call.set('x-signature', signature ?? sign(dataId, requestId));
  };

  async function snapshot(orderId: string) {
    const { rows } = await pool.query(`SELECT o.status AS order_status,
      (SELECT json_agg(json_build_object('status', p.status, 'mp', p.mercado_pago_id) ORDER BY p.created_at) FROM payments p WHERE p.order_id = o.id) AS payments,
      (SELECT count(*)::int FROM payment_events e WHERE e.order_id = o.id) AS events
      FROM donation_orders o WHERE o.id = $1::uuid`, [orderId]);
    return rows[0];
  }

  it('é a única porta aberta do pagamento: não exige login, mas exige assinatura', async () => {
    const { orderId, payment } = await orderInAnalysis(70141001);
    const before = await snapshot(orderId);
    const id = String(payment.id);

    const requestId = randomUUID();
    await http().post(`/webhooks/mercadopago?data.id=${id}&type=payment`).set('x-request-id', requestId)
      .send({ type: 'payment', data: { id } }).expect(401);                               // sem assinatura
    await notify(id, sign(id, requestId, 'segredo-errado'), requestId).expect(401);        // outro segredo
    await notify(id, sign('99999999', requestId), requestId).expect(401);                  // assinou outro id
    await notify(id, `ts=${Date.now()},v1=abc`, requestId).expect(401);                    // hash malformado

    // CA7: recusada antes de consultar o Mercado Pago, e nada mudou no banco.
    expect(transport).not.toHaveBeenCalled();
    expect(await snapshot(orderId)).toEqual(before);
  });

  it('CA6 e CA9: confirma pela consulta ao gateway, e a mesma notícia repetida ou simultânea muda o pedido uma vez só', async () => {
    const { orderId, intent, payment } = await orderInAnalysis(70141002);
    gatewayAnswers({ ...payment, status: 'approved' });
    const id = String(payment.id);

    const [first, concurrent] = await Promise.all([notify(id), notify(id)]);
    expect([first.status, concurrent.status]).toEqual([200, 200]);
    await notify(id).expect(200);

    const state = await snapshot(orderId);
    expect(state).toMatchObject({ order_status: 'pago', payments: [{ status: 'paga', mp: id }] });
    const { rows } = await pool.query(`SELECT count(*)::int AS confirmations FROM payment_events
      WHERE order_id = $1::uuid AND to_status = 'paga' AND origin = 'webhook'`, [orderId]);
    expect(rows[0].confirmations).toBe(1);
    const shown = await http().get(`/donation-orders/mercadopago/${orderId}`).set(ownerAuth()).set('X-Donation-Intent', intent).expect(200);
    expect(shown.body.data.status).toBe('pago');
  });

  it('CA8: notificação assinada com referência, valor, moeda ou ambiente divergente não muda nada', async () => {
    const { orderId, payment } = await orderInAnalysis(70141003);
    const before = await snapshot(orderId);
    for (const divergence of [
      { external_reference: randomUUID() },
      { transaction_amount: 0.01 },
      { currency_id: 'USD' },
      { live_mode: true },
      { metadata: { donation_payment_id: randomUUID() } },
    ]) {
      gatewayAnswers({ ...payment, status: 'approved', ...divergence } as GatewayPayment);
      await notify(String(payment.id)).expect(200);
    }
    expect(await snapshot(orderId)).toEqual(before);
  });

  it('CA9: uma atualização atrasada de análise ou recusa não regride o pedido pago', async () => {
    const { orderId, payment } = await orderInAnalysis(70141004);
    gatewayAnswers({ ...payment, status: 'approved' });
    await notify(String(payment.id)).expect(200);
    const paid = await snapshot(orderId);

    for (const late of ['in_process', 'pending', 'rejected']) {
      gatewayAnswers({ ...payment, status: late });
      await notify(String(payment.id)).expect(200);
    }
    expect(await snapshot(orderId)).toEqual(paid);
  });

  it('CA10: estorno integral confirmado pela consulta leva o pedido pago a estornado, uma vez', async () => {
    const { orderId, payment } = await orderInAnalysis(70141005);
    gatewayAnswers({ ...payment, status: 'approved' });
    await notify(String(payment.id)).expect(200);

    gatewayAnswers({ ...payment, status: 'refunded', transaction_amount_refunded: payment.transaction_amount } as GatewayPayment);
    await notify(String(payment.id)).expect(200);
    await notify(String(payment.id)).expect(200);

    expect(await snapshot(orderId)).toMatchObject({ order_status: 'estornado', payments: [{ status: 'estornada' }] });
    const { rows } = await pool.query(`SELECT count(*)::int AS refunds FROM payment_events
      WHERE order_id = $1::uuid AND to_status = 'estornada'`, [orderId]);
    expect(rows[0].refunds).toBe(1);
  });

  it('em análise → recusada ou cancelada pelo webhook volta o pedido a pendente e libera outra tentativa', async () => {
    for (const [status, attempt] of [['rejected', 'recusada'], ['cancelled', 'expirada']] as const) {
      const { orderId, payment } = await orderInAnalysis(status === 'rejected' ? 70141010 : 70141011);
      gatewayAnswers({ ...payment, status });
      await notify(String(payment.id)).expect(200);
      expect(await snapshot(orderId)).toMatchObject({ order_status: 'pendente', payments: [{ status: attempt }] });
      const { rows } = await pool.query('SELECT count(*)::int AS open FROM donation_opening_reservations WHERE order_id = $1::uuid', [orderId]);
      expect(rows[0].open).toBe(0);
    }
  });

  it('estado do gateway fora da tabela é registrado para conciliação uma vez, sem mudar o pedido', async () => {
    const { orderId, payment } = await orderInAnalysis(70141012);
    const before = await snapshot(orderId);
    gatewayAnswers({ ...payment, status: 'authorized' });
    await notify(String(payment.id)).expect(200);
    await notify(String(payment.id)).expect(200);
    const { rows } = await pool.query(`SELECT to_status, reason, origin FROM payment_events
      WHERE order_id = $1::uuid AND reason LIKE 'ESTADO_GATEWAY_%'`, [orderId]);
    expect(rows).toEqual([{ to_status: null, reason: 'ESTADO_GATEWAY_AUTHORIZED', origin: 'webhook' }]);
    const after = await snapshot(orderId);
    expect({ ...after, events: before.events }).toEqual(before);
  });

  it('pagamento da conta que não é do ContabiliNico (sem metadados ou referência inválida) responde 200 sem efeito', async () => {
    for (const foreign of [
      { id: 70141013, status: 'approved', transaction_amount: 10, currency_id: 'BRL', live_mode: false, external_reference: 'pedido-de-outra-loja' },
      { id: 70141014, status: 'approved', transaction_amount: 10, currency_id: 'BRL', live_mode: false, external_reference: 'nao-e-uuid',
        metadata: { donation_payment_id: 'tambem-nao' } },
    ]) {
      transport.mockImplementation(async () => Response.json(foreign));
      await notify(String(foreign.id)).expect(200);
    }
  });

  it('CA9: o webhook chega ANTES da resposta da cobrança e o resultado é o mesmo: pago, uma transição', async () => {
    const intent = randomUUID();
    const { body } = await http().post('/donation-orders/mercadopago').set(ownerAuth())
      .set('X-Donation-Intent', intent).send({ optionId }).expect(201);
    const orderId = body.data.orderId as string;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    let approved!: GatewayPayment;
    let posted!: () => void;
    const chargeSent = new Promise<void>((resolve) => { posted = resolve; });
    transport.mockImplementation(async (url, init) => {
      if (init?.method === 'POST') {
        approved = gatewayPayment(JSON.parse(String(init.body)), 'approved', 70141015);
        posted();
        await gate;
        return Response.json(approved, { status: 201 });
      }
      expect(String(url)).toBe('https://api.mercadopago.com/v1/payments/70141015');
      return Response.json(approved);
    });
    const charging = http().post(`/donation-orders/${orderId}/card-attempts`).set(ownerAuth())
      .set('X-Donation-Intent', intent).set('Idempotency-Key', randomUUID()).send(card).then((response) => response);
    await chargeSent;
    await notify('70141015').expect(200);
    release();
    const charged = await charging;
    expect(charged.status).toBe(200);
    expect(charged.body.data.status).toBe('pago');
    const { rows } = await pool.query(`SELECT origin FROM payment_events WHERE order_id = $1::uuid AND to_status = 'paga'`, [orderId]);
    expect(rows).toEqual([{ origin: 'webhook' }]);
  });

  it('chargeback de um pedido pago e uma segunda cobrança da mesma tentativa ficam registrados, sem mudar o pedido', async () => {
    const { orderId, payment } = await orderInAnalysis(70141016);
    gatewayAnswers({ ...payment, status: 'approved' });
    await notify(String(payment.id)).expect(200);
    gatewayAnswers({ ...payment, status: 'charged_back' });
    await notify(String(payment.id)).expect(200);
    await notify(String(payment.id)).expect(200);
    const duplicate = { ...payment, id: 70141017, status: 'approved' };
    gatewayAnswers(duplicate);
    await notify('70141017').expect(200);

    expect(await snapshot(orderId)).toMatchObject({ order_status: 'pago', payments: [{ status: 'paga', mp: String(payment.id) }] });
    const { rows } = await pool.query(`SELECT reason FROM payment_events WHERE order_id = $1::uuid AND to_status IS NULL ORDER BY reason`, [orderId]);
    expect(rows.map((row) => row.reason)).toEqual(['COBRANCA_DUPLICADA_70141017', 'ESTADO_GATEWAY_CHARGED_BACK']);
  });

  it('falha ao consultar o gateway responde 503 (para o Mercado Pago reenviar) e não muda nada', async () => {
    const { orderId, payment } = await orderInAnalysis(70141006);
    const before = await snapshot(orderId);
    transport.mockRejectedValue(new Error('Mercado Pago fora do ar'));
    await notify(String(payment.id)).expect(503);
    expect(await snapshot(orderId)).toEqual(before);
  });

  it('pagamento que não existe no gateway (o "Enviar teste" do painel) responde 200 sem efeito, para não ser reenviado para sempre', async () => {
    transport.mockImplementation(async (url) => {
      expect(String(url)).toBe('https://api.mercadopago.com/v1/payments/1212');
      return Response.json({ message: 'Payment not found', status: 404 }, { status: 404 });
    });
    await notify('1212').expect(200);
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it('notificação assinada de outro tipo, ou com id que não é de pagamento, é aceita sem consultar nada', async () => {
    const requestId = randomUUID();
    await http().post('/webhooks/mercadopago?data.id=123&type=merchant_order').set('x-request-id', requestId)
      .set('x-signature', sign('123', requestId)).send({ type: 'merchant_order', data: { id: '123' } }).expect(200);
    const other = randomUUID();
    await http().post('/webhooks/mercadopago?data.id=abc&type=payment').set('x-request-id', other)
      .set('x-signature', sign('abc', other)).send({ type: 'payment', data: { id: 'abc' } }).expect(200);
    expect(transport).not.toHaveBeenCalled();
  });
});

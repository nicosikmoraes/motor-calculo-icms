import 'dotenv/config';
import { createHash, randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { STRIPE_CHECKOUT_GATEWAY } from '../../src/donations/ports/stripe-checkout-gateway.js';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { buildOpenApiDocument } from '../../src/http/openapi.js';
import { authorization, testToken } from '../support/auth.js';
import { createDbUser, deleteDbUsers } from '../support/db-users.js';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('Defina DATABASE_URL para o PostgreSQL descartável antes de executar test:db.');

describe('Pedidos com Mercado Pago via HTTP e PostgreSQL', () => {
  const pool = new Pool({ connectionString, connectionTimeoutMillis: 3000 });
  const ordersPath = '/donation-orders/mercadopago';
  const optionIds: string[] = [];
  const retrieveCheckout = vi.fn();
  const createCheckout = vi.fn();
  const expireCheckout = vi.fn();
  let app: INestApplication<Server>;
  let ownerId: string;
  let adminId: string;
  let legacyPaymentId: string | undefined;

  beforeAll(async () => {
    ownerId = (await createDbUser(pool)).id;
    adminId = (await createDbUser(pool, 'ADMIN')).id;
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_controlled');
    vi.stubEnv('DONATION_SUCCESS_URL', 'https://example.test/donations/return?result=success');
    vi.stubEnv('DONATION_CANCEL_URL', 'https://example.test/donations/return?result=cancel');
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(STRIPE_CHECKOUT_GATEWAY).useValue({ createCheckout, retrieveCheckout, expireCheckout })
      .compile();
    app = module.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    try {
      if (app) {
        await app.get(PrismaClient).$disconnect();
        await app.close();
      }
      if (legacyPaymentId) await pool.query('DELETE FROM payments WHERE id = $1', [legacyPaymentId]);
      const users = [ownerId, adminId].filter(Boolean);
      await pool.query('DELETE FROM donation_orders WHERE user_id = ANY($1::uuid[])', [users]);
      if (optionIds.length) await pool.query('DELETE FROM donation_options WHERE id = ANY($1::uuid[])', [optionIds]);
      await deleteDbUsers(pool, users);
    } finally {
      await pool.end();
      vi.unstubAllEnvs();
    }
  });

  const http = () => request(app.getHttpServer());
  const ownerAuth = () => authorization(testToken({ sub: ownerId }));
  const createOrder = (intent: string, optionId: string) => http().post(ordersPath)
    .set(ownerAuth()).set('X-Donation-Intent', intent).send({ optionId });

  async function insertOption(amount: string, active = true): Promise<string> {
    const id = randomUUID();
    await pool.query('INSERT INTO donation_options (id, amount, active) VALUES ($1, $2, $3)', [id, amount, active]);
    optionIds.push(id);
    return id;
  }

  it('CA1: lista as opções ativas e congela em BRL o valor encontrado no banco', async () => {
    const initial = await http().get('/donation-options').set(ownerAuth()).expect(200);
    expect(initial.body.data).toEqual(expect.arrayContaining(['10.00', '25.00', '50.00'].map((amount) => ({
      id: expect.any(String), amount, currency: 'BRL',
    }))));

    const optionId = await insertOption('18.37');
    const disabled = await insertOption('19.49', false);
    const listed = await http().get('/donation-options').set(ownerAuth()).expect(200);
    expect(listed.body.data).toContainEqual({ id: optionId, amount: '18.37', currency: 'BRL' });
    expect(listed.body.data).not.toContainEqual(expect.objectContaining({ id: disabled }));

    const intent = randomUUID();
    const { body } = await createOrder(intent, optionId).expect(201);
    expect(body.data).toEqual({ orderId: expect.any(String), amount: '18.37', currency: 'BRL', status: 'pendente', attempts: [], events: [] });
    const orderUrl = `${ordersPath}/${body.data.orderId}`;
    const { rows } = await pool.query('SELECT provider, option_id, user_id, amount::text FROM donation_orders WHERE id = $1', [body.data.orderId]);
    expect(rows).toEqual([{ provider: 'mercado_pago', option_id: optionId, user_id: ownerId, amount: '18.37' }]);
    await expect(pool.query('UPDATE donation_orders SET amount = 1 WHERE id = $1', [body.data.orderId]))
      .rejects.toMatchObject({ code: '23514' });
    await pool.query('UPDATE donation_options SET amount = $2 WHERE id = $1', [optionId, '22.41']);
    await http().get(orderUrl).set(ownerAuth()).set('X-Donation-Intent', intent).expect(200, body);
    const newOrder = await createOrder(randomUUID(), optionId).expect(201);
    expect(newOrder.body.data.amount).toBe('22.41');
    await pool.query('UPDATE donation_options SET active = false WHERE id = $1', [optionId]);
    await createOrder(intent, optionId).expect(200, body);
  });

  it('CA1: rejeita preço enviado pela tela, opção indisponível e intenção ausente', async () => {
    const optionId = await insertOption('14.00', false);
    for (const id of [optionId, randomUUID()]) await createOrder(randomUUID(), id).expect(404);
    await createOrder(randomUUID(), 'id-invalido').expect(400);
    await http().post(ordersPath).set(ownerAuth()).set('X-Donation-Intent', randomUUID())
      .send({ optionId, amount: '0.50', transaction_amount: 0.50, userId: adminId }).expect(400);
    await http().post(ordersPath).set(ownerAuth()).send({ optionId }).expect(422);
    const { rows } = await pool.query('SELECT count(*)::int AS count FROM donation_orders WHERE option_id = $1', [optionId]);
    expect(rows).toEqual([{ count: 0 }]);
  });

  it('CA2: exige JWT e mantém pedido invisível para outra conta mesmo com papel ADMIN', async () => {
    const optionId = await insertOption('15.00');
    await http().get('/donation-options').expect(401);
    await http().post(ordersPath).send({ optionId }).expect(401);
    const intent = randomUUID();
    const { body } = await createOrder(intent, optionId).expect(201);
    const orderUrl = `${ordersPath}/${body.data.orderId}`;
    const admin = authorization(testToken({ sub: adminId, role: 'ADMIN' }));
    await http().get(orderUrl).set('X-Donation-Intent', intent).expect(401);
    await http().get(orderUrl).set(admin).set('X-Donation-Intent', intent).expect(404);
    await http().get(orderUrl).set(ownerAuth()).set('X-Donation-Intent', randomUUID()).expect(404);
    await http().post(ordersPath).set(admin).set('X-Donation-Intent', intent).send({ optionId }).expect(409);
    await http().get(orderUrl).set(ownerAuth()).set('X-Donation-Intent', intent).expect(200, body);
  });

  it('reutiliza a criação concorrente da mesma intenção e rejeita opção divergente', async () => {
    const optionId = await insertOption('30.10');
    const otherOptionId = await insertOption('30.20');
    const intent = randomUUID();
    const first = await Promise.all([createOrder(intent, optionId), createOrder(intent, optionId)]);
    expect(first.map(({ status }) => status).sort()).toEqual([200, 201]);
    expect(first[0].body).toEqual(first[1].body);
    await createOrder(intent, otherOptionId).expect(409);
  });

  it('CA11: mantém a consulta do Stripe e impede trocar o gateway de um pedido', async () => {
    const intent = randomUUID();
    const { rows: [legacy] } = await pool.query(
      'INSERT INTO donation_orders (intent_key_hash, amount, user_id) VALUES ($1, $2, $3) RETURNING id, provider, option_id',
      [createHash('sha256').update(intent).digest('hex'), '27.01', ownerId],
    );
    expect(legacy).toMatchObject({ provider: 'stripe', option_id: null });
    const { rows: [payment] } = await pool.query(
      'INSERT INTO payments (order_id, stripe_idempotency_key) VALUES ($1, $2) RETURNING id', [legacy.id, randomUUID()],
    );
    legacyPaymentId = payment.id;
    const oldOrder = await http().get(`/donation-orders/${legacy.id}`).set(ownerAuth()).set('X-Donation-Intent', intent).expect(200);
    expect(oldOrder.body.data).toMatchObject({ orderId: legacy.id, amount: '27.01', attempts: [{ paymentId: payment.id }] });
    await http().get(`${ordersPath}/${legacy.id}`).set(ownerAuth()).set('X-Donation-Intent', intent).expect(404);

    const optionId = await insertOption('27.01');
    await createOrder(intent, optionId).expect(409);
    const newIntent = randomUUID();
    const { body } = await createOrder(newIntent, optionId).expect(201);
    await http().get(`/donation-orders/${body.data.orderId}`).set(ownerAuth()).set('X-Donation-Intent', newIntent).expect(404);
    await http().post('/donation-orders').set(ownerAuth()).set('X-Donation-Intent', newIntent)
      .set('Idempotency-Key', randomUUID()).send({ amount: '27.01', currency: 'BRL' }).expect(409);
    await http().post(`/donation-orders/${body.data.orderId}/attempts`).set(ownerAuth()).set('X-Donation-Intent', newIntent)
      .set('Idempotency-Key', randomUUID()).expect(404);
    expect(createCheckout).not.toHaveBeenCalled();
    expect(retrieveCheckout).not.toHaveBeenCalled();
  });

  it('documenta as três operações protegidas no Swagger', () => {
    const { paths } = buildOpenApiDocument(app);
    expect(paths['/donation-options']?.get?.security).toEqual([{ bearer: [] }]);
    expect(paths[ordersPath]?.post?.security).toEqual([{ bearer: [] }]);
    expect(paths[`${ordersPath}/{id}`]?.get?.security).toEqual([{ bearer: [] }]);
  });
});

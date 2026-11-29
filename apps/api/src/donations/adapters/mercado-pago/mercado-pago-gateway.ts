import { decimalToCents } from '../../domain/donation-amount.js';
import type { MercadoPagoAttemptReference, MercadoPagoGateway, MercadoPagoPayment } from '../../ports/mercado-pago-gateway.js';

const api = 'https://api.mercadopago.com';
const invalidCardCodes = new Set(['3', '2006', '2009', '2062', '2067', '3001', '3003', '3006', '3008']);

export class MercadoPagoPaymentsAdapter implements MercadoPagoGateway {
  constructor(private readonly accessToken: string, private readonly request: typeof fetch = fetch) {}

  async charge(input: Parameters<MercadoPagoGateway['charge']>[0]) {
    const response = await this.send('/v1/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Idempotency-Key': input.paymentId },
      body: JSON.stringify({
        transaction_amount: Number(input.amount),
        token: input.token,
        description: 'Apoio ao ContabiliNico',
        installments: 1,
        binary_mode: false,
        payment_method_id: input.payment_method_id,
        issuer_id: input.issuer_id === undefined ? undefined : Number(input.issuer_id),
        payer: { email: input.email, identification: input.identification },
        external_reference: input.orderId,
        metadata: { donation_payment_id: input.paymentId },
      }),
    });
    const body: unknown = await response.json();
    const causes = record(body)?.cause;
    if (response.status === 400 && Array.isArray(causes) && causes.length > 0
      && causes.every((cause: unknown) => invalidCardCodes.has(String(record(cause)?.code)))) {
      return { kind: 'invalid-card' } as const;
    }
    if (!response.ok) throw new Error('Mercado Pago não confirmou a criação do pagamento');
    return { kind: 'payment', payment: readPayment(body) } as const;
  }

  async findPayment({ orderId, paymentId, firstSentAt }: MercadoPagoAttemptReference) {
    const query = new URLSearchParams({
      external_reference: orderId, sort: 'date_created', criteria: 'desc', range: 'date_created',
      begin_date: new Date(firstSentAt.getTime() - 60_000).toISOString(), end_date: 'NOW', limit: '50',
    });
    const response = await this.send(`/v1/payments/search?${query}`);
    if (!response.ok) throw new Error('Mercado Pago não confirmou a busca do pagamento');
    const body = record(await response.json());
    const results = body?.results;
    if (!Array.isArray(results) || record(body?.paging)?.total !== results.length) {
      throw new Error('Busca de pagamentos do Mercado Pago incompleta');
    }

    const matches = results.map(record).filter((item) => item?.external_reference === orderId
      && record(item.metadata)?.donation_payment_id === paymentId);
    if (matches.length === 0) return null;
    const id = parsePaymentId(matches[0]?.id);
    if (matches.length !== 1 || !id) throw new Error('Busca de pagamentos do Mercado Pago ambígua');

    const payment = await this.getPayment(id);
    if (!payment) throw new Error('Pagamento encontrado na busca não existe na consulta');
    if (payment.id !== id || payment.orderId !== orderId || payment.paymentId !== paymentId) {
      throw new Error('Pagamento consultado diverge da tentativa');
    }
    return payment;
  }

  async getPayment(id: string) {
    const response = await this.send(`/v1/payments/${encodeURIComponent(id)}`);
    if (response.status === 404) return null;
    if (!response.ok) throw new Error('Mercado Pago não confirmou a consulta do pagamento');
    const body: unknown = await response.json();
    // Pagamento da conta que não veio do ContabiliNico (sem referência e metadados): não é nosso.
    try { return readPayment(body); } catch { return null; }
  }

  private send(path: string, init: RequestInit = {}) {
    return this.request(new URL(path, api), {
      ...init,
      headers: { Accept: 'application/json', Authorization: `Bearer ${this.accessToken}`, ...init.headers },
      redirect: 'error',
      signal: AbortSignal.timeout(5_000),
    });
  }
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function parsePaymentId(value: unknown): string | null {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value);
  return typeof value === 'string' && /^[1-9]\d{0,29}$/.test(value) ? value : null;
}

function parseAmount(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) return decimalToCents(String(value));
  return typeof value === 'string' ? decimalToCents(value) : null;
}

function readPayment(value: unknown): MercadoPagoPayment {
  const data = record(value);
  const id = parsePaymentId(data?.id);
  const amountInCents = parseAmount(data?.transaction_amount);
  const paymentId = record(data?.metadata)?.donation_payment_id;
  if (!id || amountInCents === null || typeof paymentId !== 'string' || typeof data?.external_reference !== 'string'
    || typeof data.currency_id !== 'string' || typeof data.live_mode !== 'boolean' || typeof data.status !== 'string') {
    throw new Error('Resposta de pagamento do Mercado Pago incompleta');
  }
  return { id, orderId: data.external_reference, paymentId, amountInCents, currency: data.currency_id,
    liveMode: data.live_mode, status: data.status, refundedInCents: parseAmount(data.transaction_amount_refunded) };
}

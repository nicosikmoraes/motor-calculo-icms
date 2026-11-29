import { createHmac } from 'node:crypto';
import type { DonationOrderQueries, OwnedDonationOrder } from '../ports/donation-order-queries.js';
import type { CardAttemptInput, MercadoPagoAttemptReference, MercadoPagoGateway, MercadoPagoPayment } from '../ports/mercado-pago-gateway.js';
import { cardAbandonAfterMs, cardDispatchLeaseMs, type CardDispatch, type MercadoPagoPaymentRepository } from '../ports/mercado-pago-payment-repository.js';
import { DonationCreationError } from './donation-creation.error.js';
import { donationServiceUnavailable, findOwnedDonation, hashDonationIntent, isDonationId, toDonationOrderView } from './donation-order.js';

export interface MercadoPagoSandbox {
  publicKey: string;
  paymentFingerprintKey: string;
  operationKeySecret: string;
  gateway: MercadoPagoGateway;
}

export class MercadoPagoCharges {
  constructor(private readonly repository: MercadoPagoPaymentRepository, private readonly queries: DonationOrderQueries,
    private readonly sandbox: MercadoPagoSandbox | undefined) {}

  configuration() {
    return this.sandbox ? { publicKey: this.sandbox.publicKey } : null;
  }

  async charge(ownerId: string, orderId: string, intent: unknown, operation: unknown, card: CardAttemptInput) {
    const intentKeyHash = hashDonationIntent(intent);
    if (!intentKeyHash || !isDonationId(orderId)) return null;
    if (typeof operation !== 'string' || operation.length < 16 || operation.length > 256) {
      throw new DonationCreationError('invalid_input', { message: 'Informe uma identidade de operação válida' });
    }
    const sandbox = this.sandbox;
    if (!sandbox) {
      if (!await findOwnedDonation(this.queries, ownerId, orderId, intentKeyHash)) return null;
      throw donationServiceUnavailable();
    }

    const opening = await this.repository.reserve({
      ownerId, orderId: orderId.toLowerCase(), intentKeyHash,
      operationKey: hmac(sandbox.operationKeySecret, `mercado-pago:${operation}`),
      fingerprint: (email) => hmac(sandbox.paymentFingerprintKey,
        JSON.stringify([email, card.token, card.payment_method_id, card.issuer_id ?? null, card.identification.type, card.identification.number])),
    });
    if (!opening) return null;
    if (opening.dispatch) await this.dispatch(opening.dispatch, card, sandbox.gateway);

    const order = await findOwnedDonation(this.queries, ownerId, orderId, intentKeyHash);
    if (!order) throw donationServiceUnavailable();
    const status = order.attempts.find(({ paymentId }) => paymentId === opening.paymentId)?.status;
    return { order: toDonationOrderView(order), inFlight: status === 'pendente' || status === 'indeterminada' };
  }

  async recover(order: OwnedDonationOrder): Promise<boolean> {
    const payment = order.attempts.find(({ status }) => status === 'indeterminada' || status === 'pendente');
    if (!this.sandbox || order.status !== 'pendente' || !payment?.firstSentAt) return false;
    const abandonedDispatch = payment.status === 'pendente' && Date.now() - payment.updatedAt.getTime() >= cardDispatchLeaseMs;
    if (payment.status !== 'indeterminada' && !abandonedDispatch) return false;

    const reference = { orderId: order.orderId, paymentId: payment.paymentId, firstSentAt: payment.firstSentAt };
    try {
      const result = await this.sandbox.gateway.findPayment(reference);
      if (result) return await this.applyMatchingPayment(reference, result);
      // Nenhuma cobrança encontrada depois da janela de reenvio: a tentativa é encerrada e o pedido destrava.
      const abandoned = payment.status === 'indeterminada' && Date.now() - payment.firstSentAt.getTime() >= cardAbandonAfterMs;
      return abandoned && await this.repository.abandonUncertain(order.orderId, payment.paymentId);
    } catch {
      // A consulta pode falhar ou ainda não enxergar a tentativa. O estado gravado continua válido.
      return false;
    }
  }

  private async dispatch(attempt: CardDispatch, card: CardAttemptInput, gateway: MercadoPagoGateway) {
    let invalidCard = false;
    try {
      const recovered = attempt.replay ? await gateway.findPayment(attempt) : null;
      const result = recovered ? { kind: 'payment' as const, payment: recovered }
        : await gateway.charge({ ...card, amount: attempt.amount, email: attempt.email,
          orderId: attempt.orderId, paymentId: attempt.paymentId });
      if (result.kind === 'payment' && await this.applyMatchingPayment(attempt, result.payment)) return;
      // Depois de um timeout, um token inválido também pode ser um token já consumido.
      invalidCard = result.kind === 'invalid-card' && !attempt.replay;
    } catch {
      // Mensagens do provedor podem incluir dados da requisição. O histórico guarda apenas o motivo local.
    }
    await this.repository.finishDispatch(attempt, invalidCard ? 'CARTAO_INVALIDO' : 'RESULTADO_INCERTO');
  }

  private applyMatchingPayment(attempt: MercadoPagoAttemptReference, result: MercadoPagoPayment): Promise<boolean> {
    return result.orderId === attempt.orderId && result.paymentId === attempt.paymentId
      ? this.repository.applyPayment(result, 'gateway') : Promise.resolve(false);
  }
}

function hmac(key: string, value: string): string {
  return createHmac('sha256', key).update(value).digest('hex');
}

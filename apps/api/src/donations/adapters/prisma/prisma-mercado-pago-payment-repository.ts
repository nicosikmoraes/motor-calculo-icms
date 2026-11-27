import type { DonationOrderStatus, PaymentStatus, Prisma, PrismaClient } from '../../../generated/prisma/client.js';
import { decimalToCents } from '../../domain/donation-amount.js';
import { DonationOperationConflictError } from '../../ports/donation-creation-repository.js';
import type { MercadoPagoPayment } from '../../ports/mercado-pago-gateway.js';
import { CardAttemptBlockedError, cardDispatchLeaseMs, cardReplayWindowMs, type CardDispatch, type MercadoPagoPaymentRepository }
  from '../../ports/mercado-pago-payment-repository.js';

type LockedOrder = { amount: string; currency: string; status: DonationOrderStatus };
type PaymentTransition = { payment: PaymentStatus; order: DonationOrderStatus; reason: string | null };

const transitions = new Map<string, PaymentTransition>([
  ['approved', { payment: 'paga', order: 'pago', reason: null }],
  ['rejected', { payment: 'recusada', order: 'pendente', reason: 'RECUSA_CARTAO' }],
  ['cancelled', { payment: 'expirada', order: 'pendente', reason: 'PAGAMENTO_CANCELADO' }],
  ['pending', { payment: 'em_analise', order: 'em_analise', reason: null }],
  ['in_process', { payment: 'em_analise', order: 'em_analise', reason: null }],
]);
const settled = new Set<PaymentStatus>(['paga', 'recusada', 'expirada', 'falha_na_criacao', 'estornada']);

export class PrismaMercadoPagoPaymentRepository implements MercadoPagoPaymentRepository {
  constructor(private readonly prisma: PrismaClient) {}

  reserve({ orderId, ownerId, intentKeyHash, operationKey, fingerprint }:
    Parameters<MercadoPagoPaymentRepository['reserve']>[0]) {
    return this.prisma.$transaction(async (tx) => {
      const [order] = await tx.$queryRaw<Array<LockedOrder & { email: string }>>`
        SELECT o.amount::text AS amount, o.status, u.email
        FROM donation_orders o JOIN users u ON u.id = o.user_id
        WHERE o.id = ${orderId}::uuid AND o.user_id = ${ownerId}::uuid
          AND o.intent_key_hash = ${intentKeyHash} AND o.provider = 'mercado_pago'
        FOR NO KEY UPDATE OF o
      `;
      if (!order) return null;

      const operation = await tx.donationOperation.findUnique({
        where: { orderId_operationKey: { orderId, operationKey } },
        select: { fingerprint: true, payment: { select: { id: true, status: true, firstSentAt: true, updatedAt: true } } },
      });
      const active = await tx.donationOpeningReservation.findUnique({ where: { orderId }, select: { operationKey: true } });
      const requestFingerprint = fingerprint(order.email);
      const dispatchAt = new Date();
      const dispatch = { orderId, amount: order.amount, email: order.email, dispatchAt };

      if (operation) {
        if (operation.fingerprint !== requestFingerprint) throw new DonationOperationConflictError();
        const payment = operation.payment;
        const { id: paymentId, firstSentAt } = payment;
        const canReplay = order.status === 'pendente' && active?.operationKey === operationKey && firstSentAt
          && dispatchAt.getTime() - firstSentAt.getTime() < cardReplayWindowMs
          && (payment.status === 'indeterminada' || (payment.status === 'pendente'
            && dispatchAt.getTime() - payment.updatedAt.getTime() >= cardDispatchLeaseMs));
        if (!canReplay || !firstSentAt) return { paymentId };

        await tx.payment.update({ where: { id: paymentId }, data: { status: 'pendente', updatedAt: dispatchAt } });
        return { paymentId, dispatch: { ...dispatch, paymentId, firstSentAt, replay: true } };
      }

      if (order.status !== 'pendente' || active) throw new CardAttemptBlockedError();
      const { id: paymentId } = await tx.payment.create({
        data: { orderId, firstSentAt: dispatchAt, updatedAt: dispatchAt }, select: { id: true },
      });
      await tx.donationOperation.create({ data: { orderId, operationKey, paymentId, fingerprint: requestFingerprint } });
      await tx.donationOpeningReservation.create({ data: { orderId, operationKey } });
      return { paymentId, dispatch: { ...dispatch, paymentId, firstSentAt: dispatchAt, replay: false } };
    });
  }

  async finishDispatch({ orderId, paymentId, dispatchAt }: CardDispatch, reason: 'RESULTADO_INCERTO' | 'CARTAO_INVALIDO') {
    await this.prisma.$transaction(async (tx) => {
      if (!await lockOrder(tx, orderId)) return;
      const status = reason === 'CARTAO_INVALIDO' ? 'falha_na_criacao' : 'indeterminada';
      const updated = await tx.payment.updateMany({
        where: { id: paymentId, orderId, status: 'pendente', updatedAt: dispatchAt }, data: { status, reason },
      });
      if (updated.count === 0) return;

      if (status === 'falha_na_criacao') await this.release(tx, orderId, paymentId);
      await tx.paymentEvent.create({ data: { orderId, paymentId, origin: 'gateway', toStatus: status, reason } });
    });
  }

  async applyPayment(result: MercadoPagoPayment, origin: 'gateway' | 'webhook') {
    const { orderId, paymentId } = result;
    if (result.liveMode) return false;

    return this.prisma.$transaction(async (tx) => {
      const order = await lockOrder(tx, orderId);
      if (!order || result.currency !== order.currency || result.amountInCents !== decimalToCents(order.amount)) return false;
      const payment = await tx.payment.findFirst({
        where: { id: paymentId, orderId, stripeIdempotencyKey: null },
        select: { status: true, mercadoPagoId: true },
      });
      if (!payment || (payment.mercadoPagoId !== null && payment.mercadoPagoId !== result.id)) return false;

      let next: PaymentTransition | undefined;
      if (payment.status === 'paga' && order.status === 'pago' && result.status === 'refunded'
        && result.amountInCents === result.refundedInCents) {
        next = { payment: 'estornada', order: 'estornado', reason: 'ESTORNO_INTEGRAL' };
      } else {
        if (settled.has(payment.status) || order.status === 'pago' || order.status === 'estornado') return true;
        const active = await tx.donationOpeningReservation.findUnique({
          where: { orderId }, select: { operation: { select: { paymentId: true } } },
        });
        if (active?.operation.paymentId !== paymentId) return false;
        next = transitions.get(result.status);
      }
      if (!next) return false;
      if (next.payment === payment.status) return true;

      const confirmedAt = next.payment === 'paga' ? new Date() : undefined;
      const updated = await tx.payment.updateMany({ where: { id: paymentId, orderId, status: payment.status }, data: {
        status: next.payment, mercadoPagoId: result.id, reason: next.reason, confirmedAt,
      } });
      if (updated.count === 0) return true;
      if (next.order !== order.status) {
        await tx.donationOrder.update({ where: { id: orderId }, data: { status: next.order, confirmedAt } });
      }
      if (next.payment !== 'em_analise') await this.release(tx, orderId, paymentId);
      await tx.paymentEvent.create({ data: { orderId, paymentId, origin, toStatus: next.payment, reason: next.reason } });
      return true;
    });
  }

  private async release(tx: Prisma.TransactionClient, orderId: string, paymentId: string) {
    await tx.donationOpeningReservation.deleteMany({ where: { orderId, operation: { paymentId } } });
  }
}

async function lockOrder(tx: Prisma.TransactionClient, orderId: string): Promise<LockedOrder | undefined> {
  const [order] = await tx.$queryRaw<LockedOrder[]>`
    SELECT amount::text AS amount, currency, status FROM donation_orders
    WHERE id = ${orderId}::uuid AND provider = 'mercado_pago' FOR NO KEY UPDATE
  `;
  return order;
}

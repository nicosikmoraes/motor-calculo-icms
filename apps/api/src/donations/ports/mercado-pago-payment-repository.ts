import type { MercadoPagoAttemptReference, MercadoPagoPayment } from './mercado-pago-gateway.js';

export const cardReplayWindowMs = 10 * 60_000;
export const cardDispatchLeaseMs = 30_000;
/** Depois da janela de reenvio e de uma margem para a indexação da busca do gateway, a tentativa incerta sem cobrança encontrada é encerrada. */
export const cardAbandonAfterMs = cardReplayWindowMs + 5 * 60_000;

export interface CardDispatch extends MercadoPagoAttemptReference {
  amount: string;
  email: string;
  dispatchAt: Date;
  replay: boolean;
}

export class CardAttemptBlockedError extends Error {
  constructor() { super('O pedido já tem um pagamento em andamento ou concluído'); }
}

export interface MercadoPagoPaymentRepository {
  reserve(input: { orderId: string; ownerId: string; intentKeyHash: string; operationKey: string;
    fingerprint(email: string): string }): Promise<{ paymentId: string; dispatch?: CardDispatch } | null>;
  finishDispatch(dispatch: CardDispatch, reason: 'RESULTADO_INCERTO' | 'CARTAO_INVALIDO'): Promise<void>;
  applyPayment(payment: MercadoPagoPayment, origin: 'gateway' | 'webhook'): Promise<boolean>;
  abandonUncertain(orderId: string, paymentId: string): Promise<boolean>;
}

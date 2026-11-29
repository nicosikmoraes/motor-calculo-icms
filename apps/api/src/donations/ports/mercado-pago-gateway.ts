export interface CardAttemptInput {
  token: string;
  payment_method_id: string;
  issuer_id?: string;
  identification: { type: 'CPF'; number: string };
}

export interface MercadoPagoAttemptReference {
  orderId: string;
  paymentId: string;
  firstSentAt: Date;
}

export interface MercadoPagoPayment {
  id: string;
  orderId: string;
  paymentId: string;
  status: string;
  amountInCents: string;
  refundedInCents: string | null;
  currency: string;
  liveMode: boolean;
}

export interface MercadoPagoGateway {
  charge(input: CardAttemptInput & { orderId: string; paymentId: string; amount: string; email: string }): Promise<
    { kind: 'payment'; payment: MercadoPagoPayment } | { kind: 'invalid-card' }
  >;
  findPayment(reference: MercadoPagoAttemptReference): Promise<MercadoPagoPayment | null>;
  /**
   * Consulta um pagamento pelo id do gateway (GET /v1/payments/{id}). É a fonte de verdade do webhook.
   * `null` quando o gateway diz que ele não existe (404): não é falha temporária.
   */
  getPayment(id: string): Promise<MercadoPagoPayment | null>;
}

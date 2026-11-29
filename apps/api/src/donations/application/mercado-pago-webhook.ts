import { InvalidWebhookSignatureError, WebhookSignatureValidator } from 'mercadopago';
import type { MercadoPagoGateway } from '../ports/mercado-pago-gateway.js';
import type { MercadoPagoPaymentRepository } from '../ports/mercado-pago-payment-repository.js';

export interface MercadoPagoNotification {
  xSignature: string | undefined;
  xRequestId: string | undefined;
  /** O `data.id` da query string: é ele que entra na assinatura, e não o do corpo. */
  dataId: string | undefined;
  type: string | undefined;
}

/** Assinatura ausente, malformada ou de outro segredo: a notificação não veio do Mercado Pago. */
export class InvalidMercadoPagoSignatureError extends Error {
  constructor(readonly reason: string) { super('Assinatura do webhook inválida'); }
}

/** Sem segredo ou sem credenciais o webhook não consegue provar a origem nem consultar o pagamento. */
export class MercadoPagoWebhookUnavailableError extends Error {
  constructor() { super('Webhook do Mercado Pago indisponível'); }
}

const gatewayPaymentId = /^[1-9]\d{0,29}$/;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Recebe a notificação do Mercado Pago. A ordem é a regra de segurança:
 * 1) a assinatura, antes de tudo; 2) a consulta ao gateway pelo id assinado, porque a notificação
 * não diz o status; 3) a mesma rotina transacional da cobrança, que confere pedido, tentativa,
 * valor, moeda e ambiente e só aplica transições permitidas (idempotente por construção).
 */
export class MercadoPagoWebhook {
  constructor(
    private readonly repository: MercadoPagoPaymentRepository,
    private readonly gateway: MercadoPagoGateway | undefined,
    private readonly secret: string | undefined,
  ) {}

  async receive(notification: MercadoPagoNotification): Promise<{ applied: boolean }> {
    if (!this.secret) throw new MercadoPagoWebhookUnavailableError();
    try {
      // Sem toleranceSeconds: a do SDK trata o ts em segundos e o Mercado Pago o documenta em
      // milissegundos. Uma notificação regravada só provoca uma nova consulta ao gateway.
      WebhookSignatureValidator.validate({ xSignature: notification.xSignature, xRequestId: notification.xRequestId,
        dataId: notification.dataId, secret: this.secret });
    } catch (error) {
      if (error instanceof InvalidWebhookSignatureError) throw new InvalidMercadoPagoSignatureError(error.reason);
      throw error;
    }

    const id = notification.dataId?.trim();
    if (notification.type !== 'payment' || !id || !gatewayPaymentId.test(id)) return { applied: false };
    if (!this.gateway) throw new MercadoPagoWebhookUnavailableError();

    const payment = await this.gateway.getPayment(id);
    // Inexistente no gateway (como o "Enviar teste" do painel): 200 sem efeito, senão ele reenvia para sempre.
    if (!payment || payment.id !== id || !uuid.test(payment.orderId) || !uuid.test(payment.paymentId)) return { applied: false };
    return { applied: await this.repository.applyPayment(payment, 'webhook') };
  }
}

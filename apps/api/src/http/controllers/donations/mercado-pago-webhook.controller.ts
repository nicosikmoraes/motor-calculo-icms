import { Body, Controller, Headers, HttpCode, Logger, Post, Query, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ApiErrorEnvelopeDoc } from '../../dto/api-error.response.js';
import { WebhookReceivedEnvelopeDoc } from '../../dto/donations/webhook-received.response.js';
import { Public } from '../../decorators/public.decorator.js';
import { InvalidMercadoPagoSignatureError, MercadoPagoWebhook } from '../../../donations/application/mercado-pago-webhook.js';

/**
 * Público, de propósito: quem chama é o Mercado Pago, que não tem conta nem token aqui.
 * "Público" quer dizer "não exige login", não "aceita qualquer um": a tranca é a assinatura.
 */
@Public()
@ApiTags('webhooks')
@Controller('webhooks/mercadopago')
export class MercadoPagoWebhookController {
  private readonly logger = new Logger(MercadoPagoWebhookController.name);

  constructor(private readonly webhook: MercadoPagoWebhook) {}

  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: 'Recebe notificações de pagamento do Mercado Pago; só as assinadas levam a uma consulta ao gateway' })
  @ApiHeader({ name: 'x-signature', required: true, description: 'ts=...,v1=... (HMAC-SHA256 do manifesto)' })
  @ApiHeader({ name: 'x-request-id', required: true })
  @ApiQuery({ name: 'data.id', required: true, description: 'Id do pagamento no Mercado Pago; é o id assinado' })
  @ApiQuery({ name: 'type', required: false, example: 'payment' })
  @ApiResponse({ status: 200, description: 'Notificação tratada, repetida ou sem efeito', type: WebhookReceivedEnvelopeDoc })
  @ApiResponse({ status: 401, description: 'Assinatura ausente ou inválida; nada é consultado nem alterado', type: ApiErrorEnvelopeDoc })
  @ApiResponse({ status: 503, description: 'Falha temporária; o Mercado Pago reenvia a notificação', type: ApiErrorEnvelopeDoc })
  async receive(
    @Query('data.id') dataId: string | undefined,
    @Query('type') queryType: string | undefined,
    @Headers('x-signature') xSignature: string | undefined,
    @Headers('x-request-id') xRequestId: string | undefined,
    @Body() body: unknown,
  ): Promise<{ received: true }> {
    const bodyType = body && typeof body === 'object' ? (body as { type?: unknown }).type : undefined;
    const type = typeof queryType === 'string' ? queryType : typeof bodyType === 'string' ? bodyType : undefined;
    try {
      const { applied } = await this.webhook.receive({ xSignature, xRequestId, dataId, type });
      // "conferida": corresponde a uma tentativa e passou pela máquina de estados (mudou o estado ou já estava nele).
      this.logger.log(`Notificação ${xRequestId ?? '-'} do pagamento ${dataId ?? '-'}: ${applied ? 'conferida com o pedido' : 'ignorada'}`);
    } catch (error) {
      if (error instanceof InvalidMercadoPagoSignatureError) {
        this.logger.warn(`Notificação ${xRequestId ?? '-'} recusada: ${error.reason}`);
        throw new UnauthorizedException('Assinatura do webhook inválida');
      }
      throw new ServiceUnavailableException('Webhook do Mercado Pago temporariamente indisponível');
    }
    return { received: true };
  }
}

import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Req, Res, UnauthorizedException } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiHeader, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { CreateDonation } from '../../../donations/application/create-donation.js';
import { DonationCreationError } from '../../../donations/application/donation-creation.error.js';
import { InspectDonation } from '../../../donations/application/inspect-donation.js';
import { MercadoPagoCharges } from '../../../donations/application/mercado-pago-charges.js';
import { MercadoPagoOrders } from '../../../donations/application/mercado-pago-orders.js';
import { DonationIntentTakenError, DonationOperationConflictError, DonationOwnerNotFoundError } from '../../../donations/ports/donation-creation-repository.js';
import { CardAttemptBlockedError } from '../../../donations/ports/mercado-pago-payment-repository.js';
import type { AuthenticatedUser } from '../../../auth/guard/authenticated-user.js';
import { CurrentUser } from '../../decorators/current-user.decorator.js';
import { RetryDonation } from '../../../donations/application/retry-donation.js';
import { ApiErrorEnvelopeDoc } from '../../dto/api-error.response.js';
import { CardAttemptRequest } from '../../dto/donations/card-attempt.request.js';
import { CreateDonationRequestDoc } from '../../dto/donations/create-donation-request.doc.js';
import { CreateMercadoPagoOrderRequest } from '../../dto/donations/create-mercado-pago-order.request.js';
import { DonationOrderEnvelopeDoc } from '../../dto/donations/donation-order.response.js';
import {
  DonationAmountRejectedError,
  DonationOptionNotFoundError,
  DonationOperationReusedError,
  DonationOrderNotFoundError,
  DonationServiceUnavailableError,
  InvalidDonationRequestError,
} from '../../errors/donation-http-errors.js';

const intentHeader = ApiHeader({
  name: 'X-Donation-Intent',
  required: true,
  description: 'Chave de intenção guardada pelo aplicativo; só ela enxerga o pedido',
});
const operationHeader = ApiHeader({
  name: 'Idempotency-Key',
  required: true,
  description: 'Identidade da operação; repetir a mesma chave devolve o mesmo resultado',
});
const notFound = ApiResponse({ status: 404, description: 'Nenhum pedido seu para esta intenção (pedido de outra pessoa responde igual)', type: ApiErrorEnvelopeDoc });
const uncertain = ApiResponse({ status: 202, description: 'Situação do pagamento incerta; consulte o pedido antes de tentar de novo', type: DonationOrderEnvelopeDoc });
const unavailable = ApiResponse({ status: 503, description: 'Serviço de doações indisponível', type: ApiErrorEnvelopeDoc });

@ApiTags('doações')
// Cadeado na página /docs. A proteção em si é o AuthGuard global; isto só documenta.
@ApiBearerAuth('bearer')
@ApiResponse({ status: 401, description: 'Token ausente, adulterado ou expirado', type: ApiErrorEnvelopeDoc })
@Controller('donation-orders')
export class DonationOrdersController {
  constructor(
    private readonly createDonation: CreateDonation,
    private readonly inspectDonation: InspectDonation,
    private readonly retryDonation: RetryDonation,
    private readonly mercadoPagoOrders: MercadoPagoOrders,
    private readonly mercadoPagoCharges: MercadoPagoCharges,
  ) {}

  @Post('mercadopago')
  @ApiOperation({ summary: 'Cria um pedido Mercado Pago a partir de uma opção de apoio' })
  @intentHeader
  @ApiResponse({ status: 201, description: 'Pedido pendente criado', type: DonationOrderEnvelopeDoc })
  @ApiResponse({ status: 200, description: 'Pedido existente para a mesma intenção e opção', type: DonationOrderEnvelopeDoc })
  @ApiResponse({ status: 400, description: 'Corpo inválido', type: ApiErrorEnvelopeDoc })
  @ApiResponse({ status: 404, description: 'Opção de apoio indisponível', type: ApiErrorEnvelopeDoc })
  @ApiResponse({ status: 409, description: 'Chave de intenção já usada para outro pedido ou opção', type: ApiErrorEnvelopeDoc })
  @ApiResponse({ status: 422, description: 'Chave de intenção ausente ou inválida', type: ApiErrorEnvelopeDoc })
  @unavailable
  createMercadoPago(@CurrentUser() caller: AuthenticatedUser, @Req() request: Request,
    @Body() body: CreateMercadoPagoOrderRequest, @Res({ passthrough: true }) response: Response) {
    return this.respond(response, async () => {
      const result = await this.mercadoPagoOrders.create(caller.sub, request.header('X-Donation-Intent'), body.optionId);
      if (!result) throw new DonationOptionNotFoundError();
      response.status(result.created ? HttpStatus.CREATED : HttpStatus.OK);
      return result.order;
    });
  }

  @Get('mercadopago/:id')
  @ApiOperation({ summary: 'Consulta um pedido Mercado Pago pelo ID' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @intentHeader
  @ApiResponse({ status: 200, description: 'Pedido com tentativas e histórico', type: DonationOrderEnvelopeDoc })
  @notFound
  @unavailable
  getMercadoPago(@CurrentUser() caller: AuthenticatedUser, @Param('id') id: string,
    @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    return this.respond(response, () => this.mercadoPagoOrders.inspect(caller.sub, id, request.header('X-Donation-Intent')));
  }

  @Post(':id/card-attempts')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cria ou retoma uma tentativa de cartão Mercado Pago em sandbox' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @intentHeader
  @operationHeader
  @ApiResponse({ status: 200, description: 'Estado confirmado do pedido e da tentativa', type: DonationOrderEnvelopeDoc })
  @ApiResponse({ status: 400, description: 'Dados do formulário inválidos', type: ApiErrorEnvelopeDoc })
  @ApiResponse({ status: 409, description: 'Operação divergente ou pedido com pagamento aberto ou concluído', type: ApiErrorEnvelopeDoc })
  @ApiResponse({ status: 422, description: 'Identidade da operação ausente ou inválida', type: ApiErrorEnvelopeDoc })
  @notFound
  @uncertain
  @unavailable
  createCardAttempt(@CurrentUser() caller: AuthenticatedUser, @Param('id') id: string, @Req() request: Request,
    @Body() body: CardAttemptRequest, @Res({ passthrough: true }) response: Response) {
    return this.respond(response, async () => {
      const result = await this.mercadoPagoCharges.charge(caller.sub, id, request.header('X-Donation-Intent'),
        request.header('Idempotency-Key'), { token: body.token, payment_method_id: body.payment_method_id,
          issuer_id: body.issuer_id ?? undefined, identification: body.identification });
      if (!result) return null;
      if (result.inFlight) response.status(HttpStatus.ACCEPTED);
      return result.order;
    });
  }

  @Get('current')
  @ApiOperation({ summary: 'Consulta o pedido de doação atual desta intenção' })
  @intentHeader
  @ApiResponse({ status: 200, description: 'Pedido com tentativas e histórico', type: DonationOrderEnvelopeDoc })
  @notFound
  @uncertain
  @unavailable
  current(@CurrentUser() caller: AuthenticatedUser, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    return this.respond(response, () => this.inspectDonation.inspectCurrent(caller.sub, request.header('X-Donation-Intent')));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Consulta um pedido de doação pelo id' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @intentHeader
  @ApiResponse({ status: 200, description: 'Pedido com tentativas e histórico', type: DonationOrderEnvelopeDoc })
  @notFound
  @uncertain
  @unavailable
  get(@CurrentUser() caller: AuthenticatedUser, @Param('id') id: string, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    return this.respond(response, () => this.inspectDonation.inspect(caller.sub, id, request.header('X-Donation-Intent')));
  }

  @Post(':id/attempts')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Abre uma nova tentativa de pagamento para um pedido recusado ou expirado' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @intentHeader
  @operationHeader
  @ApiResponse({ status: 200, description: 'Pedido com a nova tentativa e a URL do Checkout', type: DonationOrderEnvelopeDoc })
  @notFound
  @ApiResponse({ status: 409, description: 'Idempotency-Key já usada em outra operação', type: ApiErrorEnvelopeDoc })
  @uncertain
  @unavailable
  retry(@CurrentUser() caller: AuthenticatedUser, @Param('id') id: string, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    return this.respond(response, () =>
      this.retryDonation.retry(caller.sub, id, request.header('X-Donation-Intent'), request.header('Idempotency-Key')));
  }

  @Post()
  @ApiOperation({ summary: 'Cria um pedido de doação e abre o Checkout do Stripe' })
  @intentHeader
  @operationHeader
  @ApiBody({ type: CreateDonationRequestDoc, examples: {
    valido: { summary: 'Doação de R$ 10,00', value: { amount: '10.00', currency: 'BRL' } },
  } })
  @ApiResponse({ status: 201, description: 'Pedido criado, com a URL do Checkout', type: DonationOrderEnvelopeDoc })
  @ApiResponse({ status: 200, description: 'Mesma operação repetida: devolve o pedido já criado', type: DonationOrderEnvelopeDoc })
  @ApiResponse({ status: 409, description: 'Idempotency-Key já usada com outro valor, ou chave de intenção que pertence a outro pedido', type: ApiErrorEnvelopeDoc })
  @ApiResponse({ status: 422, description: 'Valor ou moeda inválidos, ou valor recusado pelo Stripe (VALOR_NAO_ACEITO)', type: ApiErrorEnvelopeDoc })
  @uncertain
  @unavailable
  create(@CurrentUser() caller: AuthenticatedUser, @Req() request: Request, @Body() body: unknown, @Res({ passthrough: true }) response: Response) {
    return this.respond(response, async () => {
      const result = await this.createDonation.execute({
        intent: request.header('X-Donation-Intent'),
        operation: request.header('Idempotency-Key'),
        ownerId: caller.sub,
      }, body);
      response.status(result.replayed ? HttpStatus.OK : HttpStatus.CREATED);
      return result.donation;
    });
  }

  /** Executa o caso de uso e traduz o resultado para o contrato HTTP da história. */
  private async respond<T>(response: Response, action: () => Promise<T | null>): Promise<T | Record<string, unknown>> {
    try {
      const donation = await action();
      if (!donation) throw new DonationOrderNotFoundError();
      return donation;
    } catch (error) {
      if (error instanceof DonationCreationError && error.code === 'result_uncertain') {
        // Não é falha: o pedido existe, mas a abertura não pôde ser confirmada (CA4).
        response.status(HttpStatus.ACCEPTED);
        return error.details;
      }
      return this.failure(error);
    }
  }

  private failure(error: unknown): never {
    if (error instanceof DonationOrderNotFoundError || error instanceof DonationOptionNotFoundError) throw error;
    if (error instanceof DonationOperationConflictError || error instanceof CardAttemptBlockedError) throw new DonationOperationReusedError(error.message);
    // Sem dados do pedido existente: dizer de quem é ou quanto vale vazaria o pedido de outra pessoa.
    if (error instanceof DonationIntentTakenError) throw new DonationOperationReusedError(error.message);
    if (error instanceof DonationOwnerNotFoundError) throw new UnauthorizedException('Não autenticado');
    if (error instanceof DonationCreationError) {
      if (error.code === 'invalid_input') {
        throw new InvalidDonationRequestError(error.message, typeof error.details.field === 'string' ? error.details.field : undefined);
      }
      if (error.code === 'gateway_rejected_amount') throw new DonationAmountRejectedError(error.details);
      if (error.code === 'service_unavailable' || error.code === 'stripe_unavailable') {
        throw new DonationServiceUnavailableError(error.details);
      }
    }
    throw new DonationServiceUnavailableError();
  }
}

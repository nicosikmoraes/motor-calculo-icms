import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { MercadoPagoOrders } from '../../../donations/application/mercado-pago-orders.js';
import { ApiErrorEnvelopeDoc } from '../../dto/api-error.response.js';
import { DonationOptionsEnvelopeDoc } from '../../dto/donations/donation-options.response.js';

@ApiTags('doações')
@ApiBearerAuth('bearer')
@Controller('donation-options')
export class DonationOptionsController {
  constructor(private readonly orders: MercadoPagoOrders) {}

  @Get()
  @ApiOperation({ summary: 'Lista as opções de apoio ativas em BRL' })
  @ApiResponse({ status: 200, description: 'Opções de apoio', type: DonationOptionsEnvelopeDoc })
  @ApiResponse({ status: 401, description: 'Token ausente, adulterado ou expirado', type: ApiErrorEnvelopeDoc })
  list() {
    return this.orders.listOptions();
  }
}

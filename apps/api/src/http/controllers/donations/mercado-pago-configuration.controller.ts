import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiResponse, ApiTags } from '@nestjs/swagger';
import { MercadoPagoCharges } from '../../../donations/application/mercado-pago-charges.js';
import { ApiErrorEnvelopeDoc } from '../../dto/api-error.response.js';
import { DonationServiceUnavailableError } from '../../errors/donation-http-errors.js';

class MercadoPagoPublicConfigurationDoc {
  @ApiProperty({ type: String, description: 'Chave pública de sandbox para carregar o formulário de cartão' }) publicKey!: string;
}

class MercadoPagoConfigurationEnvelopeDoc {
  @ApiProperty({ type: MercadoPagoPublicConfigurationDoc }) data!: MercadoPagoPublicConfigurationDoc;
}

@ApiTags('doações')
@ApiBearerAuth('bearer')
@Controller('payments/mercadopago/configuration')
export class MercadoPagoConfigurationController {
  constructor(private readonly charges: MercadoPagoCharges) {}

  @Get()
  @ApiOperation({ summary: 'Fornece a chave pública de sandbox do Mercado Pago' })
  @ApiResponse({ status: 200, type: MercadoPagoConfigurationEnvelopeDoc })
  @ApiResponse({ status: 401, type: ApiErrorEnvelopeDoc })
  @ApiResponse({ status: 503, type: ApiErrorEnvelopeDoc })
  getConfiguration() {
    const configuration = this.charges.configuration();
    if (!configuration) throw new DonationServiceUnavailableError();
    return configuration;
  }
}

import { createHmac } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import type { MercadoPagoSandbox } from '../../application/mercado-pago-charges.js';
import { MercadoPagoPaymentsAdapter } from './mercado-pago-gateway.js';

export function readMercadoPagoSandbox(config: ConfigService): MercadoPagoSandbox | undefined {
  const publicKey = config.get<string>('PAGAMENTO_PUBLIC_KEY');
  const accessToken = config.get<string>('PAGAMENTO_ACCESS_TOKEN');
  if (!isTestCredential(publicKey) || !isTestCredential(accessToken)) return undefined;

  const operationKeySecret = config.get<string>('DONATION_IDENTITY_SECRET') || config.getOrThrow<string>('JWT_SECRET');
  return {
    publicKey, operationKeySecret,
    paymentFingerprintKey: createHmac('sha256', operationKeySecret).update(accessToken).digest('hex'),
    gateway: new MercadoPagoPaymentsAdapter(accessToken),
  };
}

function isTestCredential(value: unknown): value is string {
  return typeof value === 'string' && /^TEST-[A-Za-z0-9_-]+$/.test(value);
}

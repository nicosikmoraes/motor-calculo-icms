import type { INestApplication } from '@nestjs/common';

/** Cabeçalhos que a landing envia: token, JSON e as chaves de intenção e idempotência do pagamento. */
const ALLOWED_HEADERS = ['Authorization', 'Content-Type', 'X-Donation-Intent', 'Idempotency-Key'];

/** Lê CORS_ORIGINS ("https://a.com, https://b.com") e devolve só as origens preenchidas. */
export function parseCorsOrigins(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter((origin) => origin.length > 0);
}

/**
 * Libera o navegador da landing pública a chamar a API. Sem CORS_ORIGINS não libera nada:
 * o desktop chama a API pelo processo main, que não passa por CORS.
 */
export function configureCors(app: INestApplication, raw: string | undefined): void {
  const origins = parseCorsOrigins(raw);
  if (origins.length === 0) return;
  app.enableCors({
    origin: origins,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ALLOWED_HEADERS,
    maxAge: 600,
  });
}

import type { PrismaClient } from '../../../generated/prisma/client.js';
import { DonationIntentTakenError, DonationOperationConflictError, DonationOwnerNotFoundError } from '../../ports/donation-creation-repository.js';
import type { MercadoPagoOrderRepository, NewMercadoPagoOrder } from '../../ports/mercado-pago-order-repository.js';

export class PrismaMercadoPagoOrderRepository implements MercadoPagoOrderRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listActiveOptions() {
    const options = await this.prisma.donationOption.findMany({
      where: { active: true },
      orderBy: [{ amount: 'asc' }, { id: 'asc' }],
      select: { id: true, amount: true, currency: true },
    });
    return options.map(({ id, amount, currency }) => ({ id, amount: amount.toFixed(2), currency }));
  }

  createOrder({ ownerId, intentKeyHash, optionId }: NewMercadoPagoOrder) {
    return this.prisma.$transaction(async (tx) => {
      // A criação Stripe usa a mesma chave e trava para reservar a intenção.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${intentKeyHash}))`;
      const existing = await tx.donationOrder.findUnique({
        where: { intentKeyHash },
        select: { id: true, userId: true, provider: true, optionId: true },
      });
      if (existing) {
        if (existing.userId !== ownerId || existing.provider !== 'mercado_pago') throw new DonationIntentTakenError();
        if (existing.optionId !== optionId) throw new DonationOperationConflictError();
        return { orderId: existing.id, created: false };
      }

      const owners = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM users WHERE id = ${ownerId}::uuid FOR KEY SHARE
      `;
      if (owners.length === 0) throw new DonationOwnerNotFoundError();

      // Usa a opção ativa e copia o NUMERIC da mesma instrução que cria o pedido.
      const [order] = await tx.$queryRaw<Array<{ id: string }>>`
        INSERT INTO donation_orders (intent_key_hash, user_id, provider, option_id, amount, currency)
        SELECT ${intentKeyHash}, ${ownerId}::uuid, 'mercado_pago', id, amount, currency
        FROM donation_options WHERE id = ${optionId}::uuid AND active
        RETURNING id
      `;
      return order ? { orderId: order.id, created: true } : null;
    });
  }
}

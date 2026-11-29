import type { DonationOrderQueries } from '../ports/donation-order-queries.js';
import type { MercadoPagoOrderRepository } from '../ports/mercado-pago-order-repository.js';
import { DonationCreationError } from './donation-creation.error.js';
import { donationServiceUnavailable, findOwnedDonation, hashDonationIntent, toDonationOrderView } from './donation-order.js';
import type { MercadoPagoCharges } from './mercado-pago-charges.js';

export class MercadoPagoOrders {
  constructor(private readonly repository: MercadoPagoOrderRepository, private readonly queries: DonationOrderQueries,
    private readonly charges: Pick<MercadoPagoCharges, 'recover'>) {}

  listOptions() {
    return this.repository.listActiveOptions();
  }

  async create(ownerId: string, intent: unknown, optionId: string) {
    const intentKeyHash = hashDonationIntent(intent);
    if (!intentKeyHash) throw new DonationCreationError('invalid_input', { message: 'Informe uma chave de intenção válida' });

    const opening = await this.repository.createOrder({ ownerId, intentKeyHash, optionId: optionId.toLowerCase() });
    if (!opening) return null;
    const order = await this.inspectOrder(ownerId, opening.orderId, intentKeyHash);
    if (!order) throw donationServiceUnavailable();
    return { order, created: opening.created };
  }

  async inspect(ownerId: string, orderId: string, intent: unknown) {
    const intentKeyHash = hashDonationIntent(intent);
    if (!intentKeyHash) return null;
    const order = await findOwnedDonation(this.queries, ownerId, orderId, intentKeyHash);
    if (!order) return null;
    return await this.charges.recover(order) ? this.inspectOrder(ownerId, orderId, intentKeyHash) : toDonationOrderView(order);
  }

  private async inspectOrder(ownerId: string, orderId: string, intentKeyHash: string) {
    const order = await findOwnedDonation(this.queries, ownerId, orderId, intentKeyHash);
    return order && toDonationOrderView(order);
  }
}

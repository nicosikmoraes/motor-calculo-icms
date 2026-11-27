export interface DonationOptionView {
  id: string;
  amount: string;
  currency: 'BRL';
}

export interface NewMercadoPagoOrder {
  ownerId: string;
  intentKeyHash: string;
  optionId: string;
}

export interface MercadoPagoOrderRepository {
  listActiveOptions(): Promise<DonationOptionView[]>;
  createOrder(input: NewMercadoPagoOrder): Promise<{
    orderId: string;
    created: boolean;
  } | null>;
}

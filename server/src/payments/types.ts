export type NormalizedStatus = 'pending' | 'success' | 'failed' | 'abandoned';

export type NormalizedPaymentResult = {
  status: NormalizedStatus;
  amountKobo: number;
  currency: string;
  internalReference: string;
  providerReference: string;
  paidAt?: Date;
  channel?: string;
  raw?: unknown;
};

export type NormalizedEvent = {
  eventId: string;
  result: NormalizedPaymentResult;
  raw: unknown;
};

export type InvoiceForPayment = {
  id: string;
  invoiceNumber: string;
  balanceKobo: number;
  studentName: string;
  email?: string | null;
  reference?: string;
};

export type Payer = {
  name?: string;
  email?: string;
  phone?: string;
};

export type Checkout = {
  checkoutUrl: string;
  providerReference: string;
};

export interface PaymentProvider {
  key: string;
  displayName: string;
  supportedMethods: string[];
  initializePayment(invoice: InvoiceForPayment, payer: Payer): Promise<Checkout>;
  verifyPayment(providerReference: string): Promise<NormalizedPaymentResult>;
  parseWebhook(
    rawBody: string,
    headers: Record<string, string | undefined>,
  ): Promise<NormalizedEvent>;
  refund?(providerReference: string, amountKobo?: number): Promise<NormalizedPaymentResult>;
  createVirtualAccount?(input: {
    customerName: string;
    email?: string;
    phone?: string;
  }): Promise<{ accountNumber: string; bankName: string }>;
}

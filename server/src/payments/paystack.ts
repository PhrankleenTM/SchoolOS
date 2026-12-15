import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../env.js';
import type {
  Checkout,
  InvoiceForPayment,
  NormalizedEvent,
  NormalizedPaymentResult,
  Payer,
  PaymentProvider,
} from './types.js';

const BASE = 'https://api.paystack.co';

function secret(): string {
  if (!env.PAYSTACK_SECRET_KEY) {
    throw new Error('Paystack is not configured');
  }
  return env.PAYSTACK_SECRET_KEY;
}

function mapStatus(status: string): NormalizedPaymentResult['status'] {
  if (status === 'success') return 'success';
  if (status === 'failed') return 'failed';
  if (status === 'abandoned') return 'abandoned';
  return 'pending';
}

type PaystackTransaction = {
  id: number;
  status: string;
  amount: number;
  currency: string;
  reference: string;
  paid_at?: string | null;
  channel?: string;
};

export const paystackProvider: PaymentProvider = {
  key: 'paystack',
  displayName: 'Paystack',
  supportedMethods: ['card', 'bank_transfer', 'ussd', 'bank'],

  async initializePayment(invoice: InvoiceForPayment, payer: Payer): Promise<Checkout> {
    const response = await fetch(`${BASE}/transaction/initialize`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${secret()}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        email: payer.email ?? invoice.email ?? 'fees@example.com',
        amount: invoice.balanceKobo,
        currency: 'NGN',
        reference: invoice.reference ?? invoice.invoiceNumber,
        metadata: { invoiceId: invoice.id, studentName: invoice.studentName },
      }),
    });

    const body = (await response.json()) as {
      status: boolean;
      message?: string;
      data?: { authorization_url: string; reference: string };
    };

    if (!response.ok || !body.status || !body.data) {
      throw new Error(body.message ?? 'Could not initialize payment');
    }

    return {
      checkoutUrl: body.data.authorization_url,
      providerReference: body.data.reference,
    };
  },

  async verifyPayment(providerReference: string): Promise<NormalizedPaymentResult> {
    const response = await fetch(
      `${BASE}/transaction/verify/${encodeURIComponent(providerReference)}`,
      { headers: { authorization: `Bearer ${secret()}` } },
    );

    const body = (await response.json()) as {
      status: boolean;
      message?: string;
      data?: PaystackTransaction;
    };

    if (!response.ok || !body.status || !body.data) {
      throw new Error(body.message ?? 'Could not verify payment');
    }

    return {
      status: mapStatus(body.data.status),
      amountKobo: body.data.amount,
      currency: body.data.currency,
      internalReference: body.data.reference,
      providerReference: String(body.data.id),
      paidAt: body.data.paid_at ? new Date(body.data.paid_at) : undefined,
      channel: body.data.channel,
      raw: body.data,
    };
  },

  async parseWebhook(
    rawBody: string,
    headers: Record<string, string | undefined>,
  ): Promise<NormalizedEvent> {
    const signature = headers['x-paystack-signature'] ?? '';
    const expected = createHmac('sha512', secret()).update(rawBody).digest('hex');

    const signatureBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expected);
    if (
      signatureBuffer.length !== expectedBuffer.length ||
      !timingSafeEqual(signatureBuffer, expectedBuffer)
    ) {
      throw new Error('Invalid Paystack signature');
    }

    const payload = JSON.parse(rawBody) as { event: string; data: PaystackTransaction };
    const data = payload.data;

    return {
      eventId: String(data.id),
      result: {
        status: mapStatus(data.status),
        amountKobo: data.amount,
        currency: data.currency,
        internalReference: data.reference,
        providerReference: String(data.id),
        paidAt: data.paid_at ? new Date(data.paid_at) : undefined,
        channel: data.channel,
        raw: payload,
      },
      raw: payload,
    };
  },
};

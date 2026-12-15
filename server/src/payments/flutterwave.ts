import type { PaymentProvider } from './types.js';

const notReady = () => {
  throw new Error('Flutterwave adapter is not implemented yet');
};

// fill in adapter
export const flutterwaveProvider: PaymentProvider = {
  key: 'flutterwave',
  displayName: 'Flutterwave',
  supportedMethods: ['card', 'bank_transfer', 'mobile_money'],
  initializePayment: notReady,
  verifyPayment: notReady,
  parseWebhook: notReady,
};

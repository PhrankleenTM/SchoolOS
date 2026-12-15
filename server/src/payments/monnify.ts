import type { PaymentProvider } from './types.js';

const notReady = () => {
  throw new Error('Monnify adapter is not implemented yet');
};

// fill in adapter
export const monnifyProvider: PaymentProvider = {
  key: 'monnify',
  displayName: 'Monnify',
  supportedMethods: ['card', 'bank_transfer', 'reserved_account'],
  initializePayment: notReady,
  verifyPayment: notReady,
  parseWebhook: notReady,
};

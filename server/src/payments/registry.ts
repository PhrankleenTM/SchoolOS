import { flutterwaveProvider } from './flutterwave.js';
import { monnifyProvider } from './monnify.js';
import { paystackProvider } from './paystack.js';
import type { PaymentProvider } from './types.js';

const providers: PaymentProvider[] = [
  paystackProvider,
  monnifyProvider,
  flutterwaveProvider,
];

export function getProvider(key: string): PaymentProvider | undefined {
  return providers.find((provider) => provider.key === key);
}

export function enabledProviders(keys: string[]): PaymentProvider[] {
  return providers.filter((provider) => keys.includes(provider.key));
}

export const allProviders = providers;

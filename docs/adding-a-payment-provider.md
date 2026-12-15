# Adding a Payment Provider

The fees code never talks to a provider directly. It talks to the `PaymentProvider`
interface in `server/src/payments/types.ts`, so invoices, receipts and reports are
provider agnostic.

## Steps

1. Create `server/src/payments/<provider>.ts` and export a `PaymentProvider` object.
2. Implement:
   - `key` and `displayName`
   - `supportedMethods`
   - `initializePayment(invoice, payer)` returns a checkout URL and provider reference
   - `verifyPayment(providerReference)` returns a `NormalizedPaymentResult`
   - `parseWebhook(rawBody, headers)` verifies the signature and returns a
     `NormalizedEvent`
   - optional `refund` and `createVirtualAccount`
3. Register it in `server/src/payments/registry.ts`.
4. Enable it per school in `payment_provider_configs` (or the settings screen).
5. Add the env keys to `server/src/env.ts` and `.env.example` (names only in docs).
6. Add contract tests using mocked HTTP.

## Normalized result

`status` is one of `pending | success | failed | abandoned`. Amounts are always in
kobo, and `currency` is ISO 4217. Keep `raw` for the audit trail.

## Provider notes

Paystack (implemented):
- Init: `POST https://api.paystack.co/transaction/initialize`
- Verify: `GET https://api.paystack.co/transaction/verify/:reference`
- Webhook signature: `x-paystack-signature`, HMAC SHA512 of the raw body with the secret key.

Monnify (stub):
- Init: `POST /api/v1/merchant/transactions/init-transaction`
- Auth: `POST /api/v1/auth/login` returns a bearer token.
- Webhook signature: `monnify-signature`, HMAC SHA512 of the raw body.
- Also supports reserved virtual accounts per student.

Flutterwave (stub):
- Init: `POST https://api.flutterwave.com/v3/payments`
- Verify: `GET https://api.flutterwave.com/v3/transactions/:id/verify`
- Webhook signature: `verif-hash` header compared with the configured secret hash.

## Rules

- Never trust a client reported payment. Confirm with `verifyPayment` or the webhook.
- Webhooks are idempotent by provider event id (`webhook_events`).
- All money stays in kobo integers.

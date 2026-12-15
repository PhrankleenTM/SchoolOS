import { count, eq } from 'drizzle-orm';
import { auditLogs, invoices, payments, receipts } from '../db/schema/index.js';
import type { TenantDb } from '../lib/tenant.js';
import type { NormalizedPaymentResult } from './types.js';

export type ApplyOutcome =
  | { applied: true; status: string }
  | { applied: false; reason: 'payment_not_found' | 'invoice_not_found' | 'already_applied' };

export async function applyPaymentResult(
  tx: TenantDb,
  providerKey: string,
  result: NormalizedPaymentResult,
): Promise<ApplyOutcome> {
  const [payment] = await tx
    .select()
    .from(payments)
    .where(eq(payments.internalReference, result.internalReference))
    .limit(1);

  if (!payment) return { applied: false, reason: 'payment_not_found' };
  if (payment.status === 'success') return { applied: false, reason: 'already_applied' };

  const [invoice] = await tx
    .select()
    .from(invoices)
    .where(eq(invoices.id, payment.invoiceId))
    .limit(1);
  if (!invoice) return { applied: false, reason: 'invoice_not_found' };

  const rawPayload = (result.raw ?? {}) as Record<string, unknown>;

  if (result.status !== 'success') {
    await tx
      .update(payments)
      .set({
        status: result.status,
        providerReference: result.providerReference,
        rawPayload,
      })
      .where(eq(payments.id, payment.id));
    return { applied: true, status: result.status };
  }

  const amountKobo = Math.min(result.amountKobo, invoice.balanceKobo);
  const paidKobo = invoice.paidKobo + amountKobo;
  const balanceKobo = invoice.totalKobo - paidKobo;

  await tx
    .update(payments)
    .set({
      status: 'success',
      amountKobo,
      providerReference: result.providerReference,
      rawPayload,
      verifiedAt: new Date(),
      paidAt: result.paidAt ?? new Date(),
    })
    .where(eq(payments.id, payment.id));

  const [updatedInvoice] = await tx
    .update(invoices)
    .set({
      paidKobo,
      balanceKobo,
      status: balanceKobo <= 0 ? 'paid' : paidKobo > 0 ? 'partial' : 'unpaid',
    })
    .where(eq(invoices.id, invoice.id))
    .returning();

  const [existingReceipt] = await tx
    .select({ id: receipts.id })
    .from(receipts)
    .where(eq(receipts.paymentId, payment.id))
    .limit(1);

  if (!existingReceipt) {
    const [receiptRow] = await tx
      .select({ value: count() })
      .from(receipts)
      .where(eq(receipts.schoolId, invoice.schoolId));

    await tx.insert(receipts).values({
      schoolId: invoice.schoolId,
      paymentId: payment.id,
      receiptNumber: `RCP-${new Date().getFullYear()}-${String(receiptRow.value + 1).padStart(4, '0')}`,
    });
  }

  await tx.insert(auditLogs).values({
    schoolId: invoice.schoolId,
    action: 'payment_webhook_applied',
    entity: 'payments',
    entityId: payment.id,
    metadata: { provider: providerKey, amountKobo },
  });

  return { applied: true, status: updatedInvoice.status };
}

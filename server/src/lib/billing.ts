import { and, count, eq, isNull } from 'drizzle-orm';
import {
  classes,
  discounts,
  feeItems,
  feeStructures,
  invoiceItems,
  invoices,
} from '../db/schema/index.js';
import type { TenantDb } from './tenant.js';

export type InvoiceResult = {
  invoice: typeof invoices.$inferSelect;
  items: (typeof invoiceItems.$inferSelect)[];
  created: boolean;
};

export function applyDiscounts(
  gross: number,
  rows: { name: string; type: string; value: number }[],
): { total: number; lines: { description: string; amountKobo: number }[] } {
  let remaining = gross;
  const lines: { description: string; amountKobo: number }[] = [];
  for (const discount of rows) {
    const raw =
      discount.type === 'percent'
        ? Math.round((gross * discount.value) / 100)
        : discount.value;
    const amount = Math.max(0, Math.min(raw, remaining));
    if (amount === 0) continue;
    remaining -= amount;
    lines.push({ description: `Discount: ${discount.name}`, amountKobo: -amount });
  }
  return { total: remaining, lines };
}

/**
 * Makes sure a student has this term's invoice from their class level's fee
 * structure. Returns the existing invoice when one is already there, null when
 * the student has no class or the class level has no fee structure for the term.
 */
export async function ensureTermInvoice(
  tx: TenantDb,
  input: { schoolId: string; studentId: string; classId?: string | null; termId: string },
): Promise<InvoiceResult | null> {
  if (!input.classId) return null;

  const [klass] = await tx
    .select({ classLevelId: classes.classLevelId })
    .from(classes)
    .where(eq(classes.id, input.classId))
    .limit(1);
  if (!klass) return null;

  const [existing] = await tx
    .select()
    .from(invoices)
    .where(and(eq(invoices.studentId, input.studentId), eq(invoices.termId, input.termId)))
    .limit(1);

  if (existing) {
    const existingItems = await tx
      .select()
      .from(invoiceItems)
      .where(eq(invoiceItems.invoiceId, existing.id));
    return { invoice: existing, items: existingItems, created: false };
  }

  const [structure] = await tx
    .select()
    .from(feeStructures)
    .where(
      and(
        eq(feeStructures.classLevelId, klass.classLevelId),
        eq(feeStructures.termId, input.termId),
      ),
    )
    .limit(1);

  let resolved = structure;
  if (!resolved) {
    [resolved] = await tx
      .select()
      .from(feeStructures)
      .where(and(isNull(feeStructures.classLevelId), eq(feeStructures.termId, input.termId)))
      .limit(1);
  }
  if (!resolved) return null;

  const items = await tx
    .select()
    .from(feeItems)
    .where(eq(feeItems.feeStructureId, resolved.id));
  if (items.length === 0) return null;

  const gross = items.reduce((sum, item) => sum + item.amountKobo, 0);

  const discountRows = await tx
    .select()
    .from(discounts)
    .where(
      and(eq(discounts.studentId, input.studentId), eq(discounts.termId, input.termId)),
    );

  const { total, lines: discountLines } = applyDiscounts(gross, discountRows);
  const [existingRow] = await tx
    .select({ value: count() })
    .from(invoices)
    .where(eq(invoices.schoolId, input.schoolId));

  const [invoice] = await tx
    .insert(invoices)
    .values({
      schoolId: input.schoolId,
      studentId: input.studentId,
      termId: input.termId,
      invoiceNumber: `INV-${new Date().getFullYear()}-${String(existingRow.value + 1).padStart(4, '0')}`,
      totalKobo: total,
      paidKobo: 0,
      balanceKobo: total,
      status: total === 0 ? 'paid' : 'unpaid',
    })
    .returning();

  const createdItems = await tx
    .insert(invoiceItems)
    .values([
      ...items.map((item) => ({
        schoolId: input.schoolId,
        invoiceId: invoice.id,
        description: item.name,
        amountKobo: item.amountKobo,
      })),
      ...discountLines.map((line) => ({
        schoolId: input.schoolId,
        invoiceId: invoice.id,
        description: line.description,
        amountKobo: line.amountKobo,
      })),
    ])
    .returning();

  return { invoice, items: createdItems, created: true };
}

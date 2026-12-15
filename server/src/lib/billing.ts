import { and, count, eq } from 'drizzle-orm';
import {
  classes,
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
  if (!structure) return null;

  const items = await tx
    .select()
    .from(feeItems)
    .where(eq(feeItems.feeStructureId, structure.id));
  if (items.length === 0) return null;

  const total = items.reduce((sum, item) => sum + item.amountKobo, 0);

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
    .values(
      items.map((item) => ({
        schoolId: input.schoolId,
        invoiceId: invoice.id,
        description: item.name,
        amountKobo: item.amountKobo,
      })),
    )
    .returning();

  return { invoice, items: createdItems, created: true };
}

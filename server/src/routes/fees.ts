import { and, asc, count, desc, eq, gt, gte, inArray, isNull, lte, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  classes,
  classLevels,
  discounts,
  expenses,
  feeItems,
  feeStructures,
  guardians,
  invoiceItems,
  invoices,
  paymentProviderConfigs,
  payments,
  receipts,
  schools,
  studentGuardians,
  students,
  terms,
  users,
} from '../db/schema/index.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import { allProviders, getProvider } from '../payments/registry.js';
import { resolveChild } from '../lib/portal.js';
import { ensureTermInvoice, applyDiscounts } from '../lib/billing.js';
import { requireFeature } from '../lib/features.js';
import { ADMIN_ROLES, FINANCE_ROLES } from '../lib/roles.js';
import type { AppEnv } from '../types.js';
import type { TenantDb } from '../lib/tenant.js';

export const feesRoutes = new Hono<AppEnv>();

feesRoutes.use('*', loadSession, tenantDb);
feesRoutes.use('*', requireFeature('fees'));

const money = requireRole(...FINANCE_ROLES);

const structureInput = z.object({
  classLevelId: z.string().uuid().nullable().optional(),
  termId: z.string().uuid(),
  name: z.string().min(2).max(120),
  items: z
    .array(
      z.object({
        name: z.string().min(1).max(120),
        amountKobo: z.number().int().positive(),
        isOptional: z.boolean().optional(),
      }),
    )
    .min(1),
});

const generateInput = z.object({
  termId: z.string().uuid(),
  classLevelId: z.string().uuid().optional(),
  wholeSchool: z.boolean().optional(),
});

const manualPaymentInput = z.object({
  invoiceId: z.string().uuid(),
  amountKobo: z.number().int().positive(),
  method: z.enum(['cash', 'transfer', 'pos', 'other']),
  reference: z.string().max(120).optional(),
});

feesRoutes.get('/structures', async (c) => {
  const tx = c.get('db');
  const structures = await tx
    .select()
    .from(feeStructures)
    .orderBy(desc(feeStructures.createdAt));
  const items = await tx.select().from(feeItems);
  return c.json(
    structures.map((structure) => ({
      ...structure,
      items: items.filter((item) => item.feeStructureId === structure.id),
    })),
  );
});

feesRoutes.post('/structures', money, async (c) => {
  const parsed = structureInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: 'Invalid input', details: parsed.error.flatten() }, 400);
  }

  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;
  const input = parsed.data;

  const [existing] = await tx
    .select({ id: feeStructures.id })
    .from(feeStructures)
    .where(
      and(
        input.classLevelId
          ? eq(feeStructures.classLevelId, input.classLevelId)
          : isNull(feeStructures.classLevelId),
        eq(feeStructures.termId, input.termId),
      ),
    )
    .limit(1);
  if (existing) {
    return c.json(
      {
        error:
          'A fee structure already exists for this class level and term. Delete it in Saved fee structures before saving another.',
      },
      409,
    );
  }

  try {
    const result = await tx.transaction(async (nested) => {
      const [structure] = await nested
        .insert(feeStructures)
        .values({
          schoolId,
          classLevelId: input.classLevelId,
          termId: input.termId,
          name: input.name,
        })
        .returning();

      await nested.insert(feeItems).values(
        input.items.map((item) => ({
          schoolId,
          feeStructureId: structure.id,
          name: item.name,
          amountKobo: item.amountKobo,
          isOptional: item.isOptional ?? false,
        })),
      );

      return structure;
    });

    return c.json(result, 201);
  } catch {
    return c.json({ error: 'A fee structure for this class and term exists' }, 409);
  }
});

feesRoutes.delete('/structures/:id', money, async (c) => {
  const [row] = await c
    .get('db')
    .delete(feeStructures)
    .where(eq(feeStructures.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

feesRoutes.post('/invoices/generate', money, async (c) => {
  const parsed = generateInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;
  const { termId, classLevelId, wholeSchool } = parsed.data;

  if (!classLevelId && !wholeSchool) {
    return c.json({ error: 'Select a class level or the whole school' }, 400);
  }

  const roster = await tx
    .select({ studentId: students.id, classId: students.classId })
    .from(students)
    .innerJoin(classes, eq(students.classId, classes.id))
    .where(
      and(
        isNull(students.deletedAt),
        classLevelId ? eq(classes.classLevelId, classLevelId) : undefined,
      ),
    );

  let created = 0;
  let skipped = 0;
  let noStructure = 0;

  for (const student of roster) {
    const invoice = await ensureTermInvoice(tx, {
      schoolId,
      studentId: student.studentId,
      classId: student.classId ?? undefined,
      termId,
    });
    if (invoice?.created) created += 1;
    else if (invoice) skipped += 1;
    else noStructure += 1;
  }

  return c.json({ created, skipped, noStructure, students: roster.length });
});

feesRoutes.get('/invoices', async (c) => {
  const tx = c.get('db');
  const termId = c.req.query('termId');
  const classId = c.req.query('classId');
  const classLevelId = c.req.query('classLevelId');
  const status = c.req.query('status');
  const page = Math.max(1, Number(c.req.query('page') ?? 1));
  const pageSize = Math.min(50, Math.max(5, Number(c.req.query('pageSize') ?? 10)));

  const filters = [];
  if (termId) filters.push(eq(invoices.termId, termId));
  if (classId) filters.push(eq(students.classId, classId));
  if (classLevelId) filters.push(eq(classes.classLevelId, classLevelId));
  if (status === 'unpaid' || status === 'partial' || status === 'paid' || status === 'cancelled') {
    filters.push(eq(invoices.status, status));
  }
  const where = filters.length > 0 ? and(...filters) : undefined;

  const rows = await tx
    .select({
      id: invoices.id,
      invoiceNumber: invoices.invoiceNumber,
      studentId: invoices.studentId,
      studentName: users.name,
      regNumber: users.regNumber,
      totalKobo: invoices.totalKobo,
      paidKobo: invoices.paidKobo,
      balanceKobo: invoices.balanceKobo,
      status: invoices.status,
      dueDate: invoices.dueDate,
      classId: students.classId,
    })
    .from(invoices)
    .innerJoin(students, eq(invoices.studentId, students.id))
    .innerJoin(users, eq(students.userId, users.id))
    .leftJoin(classes, eq(students.classId, classes.id))
    .where(where)
    .orderBy(asc(users.name))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  const [total] = await tx
    .select({ value: count() })
    .from(invoices)
    .innerJoin(students, eq(invoices.studentId, students.id))
    .leftJoin(classes, eq(students.classId, classes.id))
    .where(where);

  return c.json({ rows, total: total.value, page, pageSize });
});

feesRoutes.get('/invoices/:id', async (c) => {
  const tx = c.get('db');
  const [invoice] = await tx
    .select()
    .from(invoices)
    .where(eq(invoices.id, c.req.param('id')))
    .limit(1);
  if (!invoice) return c.json({ error: 'Not found' }, 404);

  const items = await tx
    .select()
    .from(invoiceItems)
    .where(eq(invoiceItems.invoiceId, invoice.id));
  const paymentRows = await tx
    .select()
    .from(payments)
    .where(eq(payments.invoiceId, invoice.id))
    .orderBy(desc(payments.createdAt));
  const receiptRows = await tx
    .select()
    .from(receipts)
    .where(eq(receipts.schoolId, invoice.schoolId));

  return c.json({
    invoice,
    items,
    payments: paymentRows,
    receipts: receiptRows.filter((receipt) =>
      paymentRows.some((payment) => payment.id === receipt.paymentId),
    ),
  });
});

feesRoutes.delete('/invoices/:id', money, async (c) => {
  const tx = c.get('db');
  const [invoice] = await tx
    .select()
    .from(invoices)
    .where(eq(invoices.id, c.req.param('id')))
    .limit(1);
  if (!invoice) return c.json({ error: 'Not found' }, 404);
  if (invoice.paidKobo > 0) {
    return c.json({ error: 'This invoice has payments and cannot be deleted' }, 400);
  }

  await tx.delete(payments).where(eq(payments.invoiceId, invoice.id));
  await tx.delete(invoiceItems).where(eq(invoiceItems.invoiceId, invoice.id));
  await tx.delete(invoices).where(eq(invoices.id, invoice.id));

  return c.json({ ok: true });
});

feesRoutes.post('/payments/manual', money, async (c) => {
  const parsed = manualPaymentInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;
  const session = c.get('session')!;
  const input = parsed.data;

  const [invoice] = await tx
    .select()
    .from(invoices)
    .where(eq(invoices.id, input.invoiceId))
    .limit(1);
  if (!invoice) return c.json({ error: 'Invoice not found' }, 404);
  if (input.amountKobo > invoice.balanceKobo) {
    return c.json({ error: 'Amount is more than the outstanding balance' }, 400);
  }

  const [receiptRow] = await tx
    .select({ value: count() })
    .from(receipts)
    .where(eq(receipts.schoolId, schoolId));

  const [payment] = await tx
    .insert(payments)
    .values({
      schoolId,
      invoiceId: invoice.id,
      studentId: invoice.studentId,
      amountKobo: input.amountKobo,
      method: input.method,
      provider: 'manual',
      providerReference: input.reference,
      internalReference: `PAY-${Date.now()}`,
      status: 'success',
      verifiedAt: new Date(),
      paidAt: new Date(),
      recordedBy: session.user.id,
    })
    .returning();

  const paidKobo = invoice.paidKobo + input.amountKobo;
  const balanceKobo = invoice.totalKobo - paidKobo;
  const [updated] = await tx
    .update(invoices)
    .set({
      paidKobo,
      balanceKobo,
      status: balanceKobo === 0 ? 'paid' : paidKobo > 0 ? 'partial' : 'unpaid',
    })
    .where(eq(invoices.id, invoice.id))
    .returning();

  const [receipt] = await tx
    .insert(receipts)
    .values({
      schoolId,
      paymentId: payment.id,
      receiptNumber: `RCP-${new Date().getFullYear()}-${String(receiptRow.value + 1).padStart(4, '0')}`,
    })
    .returning();

  return c.json({ payment, receipt, invoice: updated }, 201);
});

feesRoutes.get('/summary', async (c) => {
  const termId = c.req.query('termId');
  const where = termId ? eq(invoices.termId, termId) : undefined;

  const [row] = await c
    .get('db')
    .select({
      expected: sql<number>`coalesce(sum(${invoices.totalKobo}), 0)::int`,
      collected: sql<number>`coalesce(sum(${invoices.paidKobo}), 0)::int`,
      outstanding: sql<number>`coalesce(sum(${invoices.balanceKobo}), 0)::int`,
      invoices: count(),
    })
    .from(invoices)
    .where(where);

  return c.json(row);
});

function toCsv(rows: (string | number | null | undefined)[][]): string {
  return rows
    .map((row) =>
      row.map((value) => `"${String(value ?? '').replace(/"/g, '""')}"`).join(','),
    )
    .join('\n');
}

async function collectionByClass(tx: TenantDb, termId?: string) {
  const where = termId ? eq(invoices.termId, termId) : undefined;
  return tx
    .select({
      classId: students.classId,
      className: classes.name,
      levelName: classLevels.name,
      students: sql<number>`count(distinct ${invoices.studentId})::int`,
      expected: sql<number>`coalesce(sum(${invoices.totalKobo}), 0)::int`,
      collected: sql<number>`coalesce(sum(${invoices.paidKobo}), 0)::int`,
      outstanding: sql<number>`coalesce(sum(${invoices.balanceKobo}), 0)::int`,
      invoices: count(),
    })
    .from(invoices)
    .innerJoin(students, eq(invoices.studentId, students.id))
    .leftJoin(classes, eq(students.classId, classes.id))
    .leftJoin(classLevels, eq(classes.classLevelId, classLevels.id))
    .where(where)
    .groupBy(students.classId, classes.name, classLevels.name)
    .orderBy(asc(classLevels.name), asc(classes.name));
}

async function debtorReportRows(
  tx: TenantDb,
  termId?: string,
  classId?: string,
  classLevelId?: string,
) {
  const filters = [gt(invoices.balanceKobo, 0)];
  if (termId) filters.push(eq(invoices.termId, termId));
  if (classId) filters.push(eq(students.classId, classId));
  if (classLevelId) filters.push(eq(classes.classLevelId, classLevelId));

  return tx
    .select({
      studentId: students.id,
      name: users.name,
      regNumber: users.regNumber,
      classId: students.classId,
      className: classes.name,
      levelName: classLevels.name,
      invoices: count(),
      expected: sql<number>`coalesce(sum(${invoices.totalKobo}), 0)::int`,
      paid: sql<number>`coalesce(sum(${invoices.paidKobo}), 0)::int`,
      balance: sql<number>`coalesce(sum(${invoices.balanceKobo}), 0)::int`,
      oldestDue: sql<string | null>`min(${invoices.dueDate})`,
    })
    .from(invoices)
    .innerJoin(students, eq(invoices.studentId, students.id))
    .innerJoin(users, eq(students.userId, users.id))
    .leftJoin(classes, eq(students.classId, classes.id))
    .leftJoin(classLevels, eq(classes.classLevelId, classLevels.id))
    .where(and(...filters))
    .groupBy(
      students.id,
      users.name,
      users.regNumber,
      students.classId,
      classes.name,
      classLevels.name,
    )
    .orderBy(desc(sql`coalesce(sum(${invoices.balanceKobo}), 0)`));
}

feesRoutes.get('/reports/summary', money, async (c) => {
  const termId = c.req.query('termId');
  const where = termId ? eq(invoices.termId, termId) : undefined;
  const tx = c.get('db');

  const totalsSelect = {
    expected: sql<number>`coalesce(sum(${invoices.totalKobo}), 0)::int`,
    collected: sql<number>`coalesce(sum(${invoices.paidKobo}), 0)::int`,
    outstanding: sql<number>`coalesce(sum(${invoices.balanceKobo}), 0)::int`,
    invoices: count(),
  };

  const [overall] = await tx.select(totalsSelect).from(invoices).where(where);

  const byStatus = await tx
    .select({ status: invoices.status, ...totalsSelect })
    .from(invoices)
    .where(where)
    .groupBy(invoices.status);

  const byClass = await collectionByClass(tx, termId);

  const [term] = termId
    ? await tx
        .select({ startDate: terms.startDate, endDate: terms.endDate })
        .from(terms)
        .where(eq(terms.id, termId))
        .limit(1)
    : [];

  const expenseFilters = [];
  if (term?.startDate) expenseFilters.push(gte(expenses.spentAt, term.startDate));
  if (term?.endDate) expenseFilters.push(lte(expenses.spentAt, term.endDate));

  const [expenseRow] = await tx
    .select({
      total: sql<number>`coalesce(sum(${expenses.amountKobo}), 0)::int`,
      count: count(),
    })
    .from(expenses)
    .where(expenseFilters.length > 0 ? and(...expenseFilters) : undefined);

  return c.json({
    termId: termId ?? null,
    overall,
    byStatus,
    byClass,
    expenses: expenseRow,
    net: overall.collected - expenseRow.total,
  });
});

feesRoutes.get('/reports/debtors', money, async (c) => {
  const termId = c.req.query('termId');
  const classId = c.req.query('classId');

  const rows = await debtorReportRows(
    c.get('db'),
    termId,
    classId,
    c.req.query('classLevelId'),
  );

  const totals = rows.reduce(
    (sum, row) => ({
      expected: sum.expected + row.expected,
      paid: sum.paid + row.paid,
      balance: sum.balance + row.balance,
    }),
    { expected: 0, paid: 0, balance: 0 },
  );

  return c.json({ rows, totals: { ...totals, students: rows.length } });
});

feesRoutes.get('/reports/debtors/export', money, async (c) => {
  const rows = await debtorReportRows(
    c.get('db'),
    c.req.query('termId'),
    c.req.query('classId'),
    c.req.query('classLevelId'),
  );
  const csv = toCsv([
    [
      'Student',
      'Reg number',
      'Class',
      'Invoices',
      'Expected (NGN)',
      'Paid (NGN)',
      'Balance (NGN)',
      'Oldest due',
    ],
    ...rows.map((row) => [
      row.name,
      row.regNumber,
      row.levelName && row.className ? `${row.levelName} ${row.className}` : 'Unassigned',
      row.invoices,
      row.expected / 100,
      row.paid / 100,
      row.balance / 100,
      row.oldestDue,
    ]),
  ]);
  c.header('content-type', 'text/csv; charset=utf-8');
  c.header('content-disposition', 'attachment; filename="fee-debtors.csv"');
  return c.body(csv);
});

feesRoutes.get('/reports/summary/export', money, async (c) => {
  const rows = await collectionByClass(c.get('db'), c.req.query('termId'));
  const csv = toCsv([
    ['Class', 'Students', 'Invoices', 'Expected (NGN)', 'Collected (NGN)', 'Outstanding (NGN)'],
    ...rows.map((row) => [
      row.levelName && row.className ? `${row.levelName} ${row.className}` : 'Unassigned',
      row.students,
      row.invoices,
      row.expected / 100,
      row.collected / 100,
      row.outstanding / 100,
    ]),
  ]);
  c.header('content-type', 'text/csv; charset=utf-8');
  c.header('content-disposition', 'attachment; filename="fee-collection.csv"');
  return c.body(csv);
});

feesRoutes.get('/reports/debtors/:studentId/statement', money, async (c) => {
  const tx = c.get('db');
  const studentId = c.req.param('studentId');
  const termId = c.req.query('termId');

  const [student] = await tx
    .select({
      id: students.id,
      name: users.name,
      regNumber: users.regNumber,
      email: users.email,
      phone: users.phone,
      status: students.status,
      classId: students.classId,
      className: classes.name,
      levelName: classLevels.name,
      admissionDate: students.admissionDate,
    })
    .from(students)
    .innerJoin(users, eq(students.userId, users.id))
    .leftJoin(classes, eq(students.classId, classes.id))
    .leftJoin(classLevels, eq(classes.classLevelId, classLevels.id))
    .where(eq(students.id, studentId))
    .limit(1);

  if (!student) return c.json({ error: 'Not found' }, 404);

  const filters = [eq(invoices.studentId, studentId)];
  if (termId) filters.push(eq(invoices.termId, termId));
  const invoiceRows = await tx
    .select()
    .from(invoices)
    .where(and(...filters))
    .orderBy(asc(invoices.createdAt));

  const invoiceIds = invoiceRows.map((row) => row.id);
  const itemRows =
    invoiceIds.length > 0
      ? await tx
          .select()
          .from(invoiceItems)
          .where(inArray(invoiceItems.invoiceId, invoiceIds))
      : [];
  const paymentRows =
    invoiceIds.length > 0
      ? await tx
          .select()
          .from(payments)
          .where(
            and(inArray(payments.invoiceId, invoiceIds), eq(payments.status, 'success')),
          )
          .orderBy(asc(payments.paidAt))
      : [];
  const receiptRows =
    paymentRows.length > 0
      ? await tx
          .select()
          .from(receipts)
          .where(inArray(receipts.paymentId, paymentRows.map((row) => row.id)))
      : [];

  const guardianRows = await tx
    .select({
      id: guardians.id,
      firstName: guardians.firstName,
      lastName: guardians.lastName,
      phone: guardians.phone,
      email: guardians.email,
      relationship: guardians.relationship,
      isPrimary: studentGuardians.isPrimary,
    })
    .from(studentGuardians)
    .innerJoin(guardians, eq(studentGuardians.guardianId, guardians.id))
    .where(eq(studentGuardians.studentId, studentId));

  const [school] = await tx
    .select()
    .from(schools)
    .where(eq(schools.id, c.get('schoolId')!))
    .limit(1);
  const [term] = termId
    ? await tx.select().from(terms).where(eq(terms.id, termId)).limit(1)
    : [];

  return c.json({
    student,
    school: {
      name: school?.name,
      logoUrl: school?.logoUrl,
      motto: school?.motto,
      address: school?.address,
      phone: school?.phone,
      email: school?.email,
    },
    term: term ?? null,
    guardians: guardianRows,
    invoices: invoiceRows.map((invoice) => ({
      ...invoice,
      items: itemRows.filter((item) => item.invoiceId === invoice.id),
      payments: paymentRows
        .filter((payment) => payment.invoiceId === invoice.id)
        .map((payment) => ({
          ...payment,
          receipt: receiptRows.find((receipt) => receipt.paymentId === payment.id) ?? null,
        })),
    })),
    summary: {
      expected: invoiceRows.reduce((sum, row) => sum + row.totalKobo, 0),
      paid: invoiceRows.reduce((sum, row) => sum + row.paidKobo, 0),
      balance: invoiceRows.reduce((sum, row) => sum + row.balanceKobo, 0),
    },
  });
});

feesRoutes.get('/me', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;

  const resolved = await resolveChild(tx, session.user, c.req.query('studentId'));
  if ('error' in resolved) {
    return c.json({ error: resolved.error }, 403);
  }

  const rows = await tx
    .select({
      id: invoices.id,
      invoiceNumber: invoices.invoiceNumber,
      totalKobo: invoices.totalKobo,
      paidKobo: invoices.paidKobo,
      balanceKobo: invoices.balanceKobo,
      status: invoices.status,
      termId: invoices.termId,
      createdAt: invoices.createdAt,
    })
    .from(invoices)
    .where(eq(invoices.studentId, resolved.child.studentId))
    .orderBy(desc(invoices.createdAt));

  return c.json({
    child: resolved.child,
    invoices: rows,
    summary: {
      expected: rows.reduce((sum, row) => sum + row.totalKobo, 0),
      paid: rows.reduce((sum, row) => sum + row.paidKobo, 0),
      balance: rows.reduce((sum, row) => sum + row.balanceKobo, 0),
    },
  });
});

feesRoutes.post('/invoices/:id/pay', async (c) => {
  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;

  const [invoice] = await tx
    .select()
    .from(invoices)
    .where(eq(invoices.id, c.req.param('id')))
    .limit(1);
  if (!invoice) return c.json({ error: 'Not found' }, 404);
  if (invoice.balanceKobo <= 0) return c.json({ error: 'This invoice is fully paid' }, 400);

  const configs = await tx
    .select()
    .from(paymentProviderConfigs)
    .where(eq(paymentProviderConfigs.schoolId, schoolId));
  const enabled = configs.filter((row) => row.enabled);
  const chosen = enabled.find((row) => row.isDefault) ?? enabled[0];
  const provider = chosen ? getProvider(chosen.provider) : getProvider('paystack');
  if (!provider) return c.json({ error: 'No payment provider is enabled' }, 400);

  const [student] = await tx
    .select({ name: users.name, email: users.email })
    .from(students)
    .innerJoin(users, eq(students.userId, users.id))
    .where(eq(students.id, invoice.studentId))
    .limit(1);

  const reference = `${invoice.invoiceNumber}-${Date.now().toString(36)}`;

  try {
    const checkout = await provider.initializePayment(
      {
        id: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        balanceKobo: invoice.balanceKobo,
        studentName: student?.name ?? 'Student',
        email: student?.email,
        reference,
      },
      { email: student?.email ?? undefined, name: student?.name },
    );

    await tx.insert(payments).values({
      schoolId,
      invoiceId: invoice.id,
      studentId: invoice.studentId,
      amountKobo: invoice.balanceKobo,
      method: 'online',
      provider: provider.key,
      providerReference: checkout.providerReference,
      internalReference: reference,
      status: 'pending',
    });

    return c.json({ checkoutUrl: checkout.checkoutUrl, provider: provider.key });
  } catch (cause) {
    return c.json(
      { error: cause instanceof Error ? cause.message : 'Could not start payment' },
      503,
    );
  }
});

feesRoutes.get('/providers', async (c) => {
  const configs = await c
    .get('db')
    .select()
    .from(paymentProviderConfigs)
    .where(eq(paymentProviderConfigs.schoolId, c.get('schoolId')!));

  return c.json(
    allProviders.map((provider) => {
      const config = configs.find((row) => row.provider === provider.key);
      return {
        key: provider.key,
        displayName: provider.displayName,
        supportedMethods: provider.supportedMethods,
        enabled: config?.enabled ?? false,
        isDefault: config?.isDefault ?? false,
        mode: config?.mode ?? 'test',
      };
    }),
  );
});

feesRoutes.patch('/providers/:key', requireRole(...ADMIN_ROLES), async (c) => {
  const key = c.req.param('key');
  if (!getProvider(key)) return c.json({ error: 'Unknown provider' }, 404);

  const parsed = z
    .object({
      enabled: z.boolean().optional(),
      isDefault: z.boolean().optional(),
      mode: z.enum(['test', 'live']).optional(),
    })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;

  if (parsed.data.isDefault) {
    await tx
      .update(paymentProviderConfigs)
      .set({ isDefault: false })
      .where(eq(paymentProviderConfigs.schoolId, schoolId));
  }

  const [existing] = await tx
    .select()
    .from(paymentProviderConfigs)
    .where(
      and(
        eq(paymentProviderConfigs.schoolId, schoolId),
        eq(paymentProviderConfigs.provider, key),
      ),
    )
    .limit(1);

  if (existing) {
    const [row] = await tx
      .update(paymentProviderConfigs)
      .set(parsed.data)
      .where(eq(paymentProviderConfigs.id, existing.id))
      .returning();
    return c.json(row);
  }

  const [row] = await tx
    .insert(paymentProviderConfigs)
    .values({
      schoolId,
      provider: key,
      enabled: parsed.data.enabled ?? false,
      isDefault: parsed.data.isDefault ?? false,
      mode: parsed.data.mode ?? 'test',
    })
    .returning();

  return c.json(row, 201);
});

const discountInput = z.object({
  studentId: z.string().uuid(),
  termId: z.string().uuid(),
  name: z.string().min(2).max(80),
  type: z.enum(['percent', 'fixed']),
  value: z.number().int().positive(),
});

feesRoutes.get('/discounts', money, async (c) => {
  const termId = c.req.query('termId');
  const studentId = c.req.query('studentId');

  const filters = [];
  if (termId) filters.push(eq(discounts.termId, termId));
  if (studentId) filters.push(eq(discounts.studentId, studentId));

  const rows = await c
    .get('db')
    .select({
      id: discounts.id,
      studentId: discounts.studentId,
      studentName: users.name,
      regNumber: users.regNumber,
      termId: discounts.termId,
      name: discounts.name,
      type: discounts.type,
      value: discounts.value,
      createdAt: discounts.createdAt,
    })
    .from(discounts)
    .innerJoin(students, eq(discounts.studentId, students.id))
    .innerJoin(users, eq(students.userId, users.id))
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(desc(discounts.createdAt));

  return c.json(rows);
});

feesRoutes.post('/discounts', money, async (c) => {
  const parsed = discountInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);
  if (parsed.data.type === 'percent' && parsed.data.value > 100) {
    return c.json({ error: 'A percentage discount cannot exceed 100' }, 400);
  }

  const [row] = await c
    .get('db')
    .insert(discounts)
    .values({ schoolId: c.get('schoolId')!, ...parsed.data })
    .returning();
  return c.json(row, 201);
});

feesRoutes.delete('/discounts/:id', money, async (c) => {
  const [row] = await c
    .get('db')
    .delete(discounts)
    .where(eq(discounts.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

feesRoutes.post('/discounts/reapply', money, async (c) => {
  const parsed = z
    .object({ studentId: z.string().uuid(), termId: z.string().uuid() })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;
  const { studentId, termId } = parsed.data;

  const invoiceRows = await tx
    .select()
    .from(invoices)
    .where(and(eq(invoices.studentId, studentId), eq(invoices.termId, termId)));
  const discountRows = await tx
    .select()
    .from(discounts)
    .where(and(eq(discounts.studentId, studentId), eq(discounts.termId, termId)));

  let updated = 0;
  let skipped = 0;

  for (const invoice of invoiceRows) {
    if (invoice.paidKobo > 0 || invoice.status === 'cancelled') {
      skipped += 1;
      continue;
    }

    const items = await tx
      .select()
      .from(invoiceItems)
      .where(eq(invoiceItems.invoiceId, invoice.id));
    const feeLines = items.filter((item) => item.amountKobo > 0);
    const gross = feeLines.reduce((sum, item) => sum + item.amountKobo, 0);
    const { total, lines } = applyDiscounts(gross, discountRows);

    await tx.delete(invoiceItems).where(eq(invoiceItems.invoiceId, invoice.id));
    await tx.insert(invoiceItems).values([
      ...feeLines.map((item) => ({
        schoolId,
        invoiceId: invoice.id,
        description: item.description,
        amountKobo: item.amountKobo,
      })),
      ...lines.map((line) => ({
        schoolId,
        invoiceId: invoice.id,
        description: line.description,
        amountKobo: line.amountKobo,
      })),
    ]);

    await tx
      .update(invoices)
      .set({
        totalKobo: total,
        balanceKobo: total - invoice.paidKobo,
        status: total === 0 ? 'paid' : 'unpaid',
      })
      .where(eq(invoices.id, invoice.id));
    updated += 1;
  }

  return c.json({ updated, skipped });
});

const expenseInput = z.object({
  title: z.string().min(2).max(120),
  category: z.string().max(60).optional(),
  amountKobo: z.number().int().positive(),
  spentAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().max(500).optional(),
});

feesRoutes.get('/expenses', money, async (c) => {
  const rows = await c
    .get('db')
    .select()
    .from(expenses)
    .orderBy(desc(expenses.spentAt), desc(expenses.createdAt));
  const total = rows.reduce((sum, row) => sum + row.amountKobo, 0);
  return c.json({ rows, total });
});

feesRoutes.post('/expenses', money, async (c) => {
  const parsed = expenseInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [row] = await c
    .get('db')
    .insert(expenses)
    .values({
      schoolId: c.get('schoolId')!,
      ...parsed.data,
      recordedBy: c.get('session')!.user.id,
    })
    .returning();
  return c.json(row, 201);
});

feesRoutes.delete('/expenses/:id', money, async (c) => {
  const [row] = await c
    .get('db')
    .delete(expenses)
    .where(eq(expenses.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

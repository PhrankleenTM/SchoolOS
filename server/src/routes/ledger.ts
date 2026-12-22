import { and, asc, desc, eq, gte, lte } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { bankAccounts, bankStatementLines, journalEntries, journalLines, ledgerAccounts, ledgerBudgets } from '../db/schema/index.js';
import { FINANCE_ROLES } from '../lib/roles.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import type { AppEnv } from '../types.js';

export const ledgerRoutes = new Hono<AppEnv>();

ledgerRoutes.use('*', loadSession, tenantDb);
const finance = requireRole(...FINANCE_ROLES);

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

const accountInput = z.object({
  code: z.string().trim().min(1).max(20),
  name: z.string().trim().min(2).max(120),
  type: z.enum(['asset', 'liability', 'equity', 'income', 'expense']),
});

const entryInput = z.object({
  entryDate: z.string().regex(datePattern),
  reference: z.string().max(60).optional(),
  description: z.string().trim().min(2).max(300),
  lines: z
    .array(
      z.object({
        accountId: z.string().uuid(),
        debitKobo: z.number().int().min(0).default(0),
        creditKobo: z.number().int().min(0).default(0),
        memo: z.string().max(300).optional(),
      }),
    )
    .min(2)
    .max(50),
});

ledgerRoutes.get('/accounts', finance, async (c) => {
  const rows = await c
    .get('db')
    .select()
    .from(ledgerAccounts)
    .orderBy(asc(ledgerAccounts.code));
  return c.json(rows);
});

ledgerRoutes.post('/accounts', finance, async (c) => {
  const parsed = accountInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  try {
    const [row] = await c
      .get('db')
      .insert(ledgerAccounts)
      .values({ schoolId: c.get('schoolId')!, ...parsed.data })
      .returning();
    return c.json(row, 201);
  } catch {
    return c.json({ error: 'An account with that code already exists' }, 409);
  }
});

ledgerRoutes.patch('/accounts/:id', finance, async (c) => {
  const parsed = z
    .object({ name: z.string().trim().min(2).max(120).optional(), active: z.boolean().optional() })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [row] = await c
    .get('db')
    .update(ledgerAccounts)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(ledgerAccounts.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json(row);
});

ledgerRoutes.delete('/accounts/:id', finance, async (c) => {
  try {
    const [row] = await c
      .get('db')
      .delete(ledgerAccounts)
      .where(eq(ledgerAccounts.id, c.req.param('id')))
      .returning({ id: ledgerAccounts.id });
    if (!row) return c.json({ error: 'Not found' }, 404);
    return c.json({ ok: true });
  } catch {
    return c.json({ error: 'This account has journal lines. Deactivate it instead.' }, 409);
  }
});

ledgerRoutes.get('/entries', finance, async (c) => {
  const tx = c.get('db');
  const from = c.req.query('from');
  const to = c.req.query('to');
  const filters = [];
  if (from) filters.push(gte(journalEntries.entryDate, from));
  if (to) filters.push(lte(journalEntries.entryDate, to));

  const entries = await tx
    .select()
    .from(journalEntries)
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(desc(journalEntries.entryDate), desc(journalEntries.createdAt))
    .limit(200);

  const lines = await tx
    .select({
      id: journalLines.id,
      entryId: journalLines.entryId,
      accountId: journalLines.accountId,
      accountCode: ledgerAccounts.code,
      accountName: ledgerAccounts.name,
      debitKobo: journalLines.debitKobo,
      creditKobo: journalLines.creditKobo,
      memo: journalLines.memo,
    })
    .from(journalLines)
    .innerJoin(ledgerAccounts, eq(journalLines.accountId, ledgerAccounts.id))
    .orderBy(asc(ledgerAccounts.code));

  return c.json(
    entries.map((entry) => ({
      ...entry,
      lines: lines.filter((line) => line.entryId === entry.id),
    })),
  );
});

ledgerRoutes.post('/entries', finance, async (c) => {
  const parsed = entryInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const { lines, ...entry } = parsed.data;
  const debit = lines.reduce((sum, line) => sum + line.debitKobo, 0);
  const credit = lines.reduce((sum, line) => sum + line.creditKobo, 0);
  if (debit !== credit) {
    return c.json({ error: 'Debits and credits must balance' }, 400);
  }
  if (debit === 0) return c.json({ error: 'The entry has no amount' }, 400);
  if (
    lines.some(
      (line) =>
        (line.debitKobo > 0 && line.creditKobo > 0) ||
        (line.debitKobo === 0 && line.creditKobo === 0),
    )
  ) {
    return c.json({ error: 'Each line needs either a debit or a credit' }, 400);
  }

  const schoolId = c.get('schoolId')!;
  const accounts = await c
    .get('db')
    .select({ id: ledgerAccounts.id })
    .from(ledgerAccounts)
    .where(eq(ledgerAccounts.schoolId, schoolId));
  const accountIds = new Set(accounts.map((account) => account.id));
  if (lines.some((line) => !accountIds.has(line.accountId))) {
    return c.json({ error: 'One or more accounts do not exist' }, 400);
  }

  const created = await c.get('db').transaction(async (tx) => {
    const [row] = await tx
      .insert(journalEntries)
      .values({ schoolId, ...entry, createdBy: c.get('session')!.user.id })
      .returning();
    await tx.insert(journalLines).values(
      lines.map((line) => ({
        schoolId,
        entryId: row.id,
        accountId: line.accountId,
        debitKobo: line.debitKobo,
        creditKobo: line.creditKobo,
        memo: line.memo,
      })),
    );
    return row;
  });

  return c.json(created, 201);
});

ledgerRoutes.delete('/entries/:id', finance, async (c) => {
  const [row] = await c
    .get('db')
    .delete(journalEntries)
    .where(eq(journalEntries.id, c.req.param('id')))
    .returning({ id: journalEntries.id });
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

ledgerRoutes.get('/budgets', finance, async (c) => {
  const period = c.req.query('period');
  const rows = await c
    .get('db')
    .select({
      id: ledgerBudgets.id,
      accountId: ledgerBudgets.accountId,
      code: ledgerAccounts.code,
      name: ledgerAccounts.name,
      type: ledgerAccounts.type,
      period: ledgerBudgets.period,
      amountKobo: ledgerBudgets.amountKobo,
    })
    .from(ledgerBudgets)
    .innerJoin(ledgerAccounts, eq(ledgerBudgets.accountId, ledgerAccounts.id))
    .where(period ? eq(ledgerBudgets.period, period) : undefined)
    .orderBy(asc(ledgerAccounts.code));
  return c.json(rows);
});

ledgerRoutes.post('/budgets', finance, async (c) => {
  const parsed = z
    .object({
      accountId: z.string().uuid(),
      period: z.string().trim().min(1).max(30),
      amountKobo: z.number().int().min(0),
    })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [row] = await c
    .get('db')
    .insert(ledgerBudgets)
    .values({ schoolId: c.get('schoolId')!, ...parsed.data })
    .onConflictDoUpdate({
      target: [ledgerBudgets.accountId, ledgerBudgets.period],
      set: { amountKobo: parsed.data.amountKobo, updatedAt: new Date() },
    })
    .returning();
  return c.json(row, 201);
});

ledgerRoutes.delete('/budgets/:id', finance, async (c) => {
  const [row] = await c
    .get('db')
    .delete(ledgerBudgets)
    .where(eq(ledgerBudgets.id, c.req.param('id')))
    .returning({ id: ledgerBudgets.id });
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

ledgerRoutes.get('/reports/trial-balance', finance, async (c) => {
  const from = c.req.query('from');
  const to = c.req.query('to');
  const filters = [];
  if (from) filters.push(gte(journalEntries.entryDate, from));
  if (to) filters.push(lte(journalEntries.entryDate, to));

  const rows = await c
    .get('db')
    .select({
      accountId: ledgerAccounts.id,
      code: ledgerAccounts.code,
      name: ledgerAccounts.name,
      type: ledgerAccounts.type,
      debitKobo: journalLines.debitKobo,
      creditKobo: journalLines.creditKobo,
    })
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalLines.entryId, journalEntries.id))
    .innerJoin(ledgerAccounts, eq(journalLines.accountId, ledgerAccounts.id))
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(asc(ledgerAccounts.code));

  const byAccount = new Map<
    string,
    { accountId: string; code: string; name: string; type: string; debit: number; credit: number }
  >();
  for (const row of rows) {
    const current = byAccount.get(row.accountId) ?? {
      accountId: row.accountId,
      code: row.code,
      name: row.name,
      type: row.type,
      debit: 0,
      credit: 0,
    };
    current.debit += row.debitKobo;
    current.credit += row.creditKobo;
    byAccount.set(row.accountId, current);
  }

  const accounts = [...byAccount.values()].map((row) => ({
    ...row,
    balanceKobo: row.debit - row.credit,
  }));
  return c.json({
    accounts,
    totals: {
      debit: accounts.reduce((sum, row) => sum + row.debit, 0),
      credit: accounts.reduce((sum, row) => sum + row.credit, 0),
    },
  });
});

ledgerRoutes.get('/reports/profit-loss', finance, async (c) => {
  const from = c.req.query('from');
  const to = c.req.query('to');
  const filters = [];
  if (from) filters.push(gte(journalEntries.entryDate, from));
  if (to) filters.push(lte(journalEntries.entryDate, to));

  const rows = await c
    .get('db')
    .select({
      accountId: ledgerAccounts.id,
      code: ledgerAccounts.code,
      name: ledgerAccounts.name,
      type: ledgerAccounts.type,
      debitKobo: journalLines.debitKobo,
      creditKobo: journalLines.creditKobo,
    })
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalLines.entryId, journalEntries.id))
    .innerJoin(ledgerAccounts, eq(journalLines.accountId, ledgerAccounts.id))
    .where(filters.length > 0 ? and(...filters) : undefined);

  const byAccount = new Map<
    string,
    { accountId: string; code: string; name: string; type: string; debit: number; credit: number }
  >();
  for (const row of rows) {
    const current = byAccount.get(row.accountId) ?? {
      accountId: row.accountId,
      code: row.code,
      name: row.name,
      type: row.type,
      debit: 0,
      credit: 0,
    };
    current.debit += row.debitKobo;
    current.credit += row.creditKobo;
    byAccount.set(row.accountId, current);
  }

  const income: { code: string; name: string; amountKobo: number }[] = [];
  const expense: { code: string; name: string; amountKobo: number }[] = [];
  for (const row of byAccount.values()) {
    if (row.type === 'income') {
      income.push({ code: row.code, name: row.name, amountKobo: row.credit - row.debit });
    } else if (row.type === 'expense') {
      expense.push({ code: row.code, name: row.name, amountKobo: row.debit - row.credit });
    }
  }

  const incomeTotal = income.reduce((sum, row) => sum + row.amountKobo, 0);
  const expenseTotal = expense.reduce((sum, row) => sum + row.amountKobo, 0);

  return c.json({
    income,
    expense,
    totals: {
      incomeKobo: incomeTotal,
      expenseKobo: expenseTotal,
      netKobo: incomeTotal - expenseTotal,
    },
  });
});

const bankAccountInput = z.object({
  name: z.string().trim().min(1).max(120),
  bankName: z.string().max(120).optional(),
  accountNumber: z.string().max(40).optional(),
  ledgerAccountId: z.string().uuid(),
});

ledgerRoutes.get('/bank-accounts', finance, async (c) => {
  const rows = await c
    .get('db')
    .select({
      id: bankAccounts.id,
      name: bankAccounts.name,
      bankName: bankAccounts.bankName,
      accountNumber: bankAccounts.accountNumber,
      ledgerAccountId: bankAccounts.ledgerAccountId,
      ledgerCode: ledgerAccounts.code,
      ledgerName: ledgerAccounts.name,
    })
    .from(bankAccounts)
    .innerJoin(ledgerAccounts, eq(bankAccounts.ledgerAccountId, ledgerAccounts.id))
    .orderBy(asc(bankAccounts.name));
  return c.json(rows);
});

ledgerRoutes.post('/bank-accounts', finance, async (c) => {
  const parsed = bankAccountInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [ledger] = await c
    .get('db')
    .select({ id: ledgerAccounts.id })
    .from(ledgerAccounts)
    .where(eq(ledgerAccounts.id, parsed.data.ledgerAccountId))
    .limit(1);
  if (!ledger) return c.json({ error: 'Ledger account not found' }, 404);

  const [row] = await c
    .get('db')
    .insert(bankAccounts)
    .values({ schoolId: c.get('schoolId')!, ...parsed.data })
    .returning();
  return c.json(row, 201);
});

ledgerRoutes.delete('/bank-accounts/:id', finance, async (c) => {
  const [row] = await c
    .get('db')
    .delete(bankAccounts)
    .where(eq(bankAccounts.id, c.req.param('id')))
    .returning({ id: bankAccounts.id });
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

ledgerRoutes.get('/bank-accounts/:id/lines', finance, async (c) => {
  const rows = await c
    .get('db')
    .select()
    .from(bankStatementLines)
    .where(eq(bankStatementLines.bankAccountId, c.req.param('id')))
    .orderBy(desc(bankStatementLines.statementDate), desc(bankStatementLines.createdAt));
  return c.json(rows);
});

ledgerRoutes.post('/bank-accounts/:id/lines', finance, async (c) => {
  const parsed = z
    .object({
      statementDate: z.string().regex(datePattern),
      description: z.string().trim().min(1).max(200),
      amountKobo: z.number().int(),
      reference: z.string().max(80).optional(),
    })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [row] = await c
    .get('db')
    .insert(bankStatementLines)
    .values({
      schoolId: c.get('schoolId')!,
      bankAccountId: c.req.param('id'),
      ...parsed.data,
    })
    .returning();
  return c.json(row, 201);
});

ledgerRoutes.patch('/bank-lines/:id', finance, async (c) => {
  const parsed = z
    .object({
      journalEntryId: z.string().uuid().nullable().optional(),
      reconciled: z.boolean().optional(),
    })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [row] = await c
    .get('db')
    .update(bankStatementLines)
    .set({
      ...(parsed.data.journalEntryId !== undefined
        ? { journalEntryId: parsed.data.journalEntryId }
        : {}),
      ...(parsed.data.reconciled !== undefined
        ? { reconciledAt: parsed.data.reconciled ? new Date() : null }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(bankStatementLines.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json(row);
});

ledgerRoutes.delete('/bank-lines/:id', finance, async (c) => {
  const [row] = await c
    .get('db')
    .delete(bankStatementLines)
    .where(eq(bankStatementLines.id, c.req.param('id')))
    .returning({ id: bankStatementLines.id });
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

ledgerRoutes.get('/bank-accounts/:id/candidates', finance, async (c) => {
  const tx = c.get('db');
  const [account] = await tx
    .select({ ledgerAccountId: bankAccounts.ledgerAccountId })
    .from(bankAccounts)
    .where(eq(bankAccounts.id, c.req.param('id')))
    .limit(1);
  if (!account) return c.json({ error: 'Not found' }, 404);

  const rows = await tx
    .select({
      entryId: journalEntries.id,
      entryDate: journalEntries.entryDate,
      description: journalEntries.description,
      debitKobo: journalLines.debitKobo,
      creditKobo: journalLines.creditKobo,
    })
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalLines.entryId, journalEntries.id))
    .where(eq(journalLines.accountId, account.ledgerAccountId))
    .orderBy(desc(journalEntries.entryDate))
    .limit(100);

  return c.json(
    rows.map((row) => ({
      entryId: row.entryId,
      entryDate: row.entryDate,
      description: row.description,
      amountKobo: row.debitKobo - row.creditKobo,
    })),
  );
});

ledgerRoutes.get('/bank-accounts/:id/reconciliation', finance, async (c) => {
  const tx = c.get('db');
  const [account] = await tx
    .select({
      id: bankAccounts.id,
      name: bankAccounts.name,
      ledgerAccountId: bankAccounts.ledgerAccountId,
    })
    .from(bankAccounts)
    .where(eq(bankAccounts.id, c.req.param('id')))
    .limit(1);
  if (!account) return c.json({ error: 'Not found' }, 404);

  const ledgerRows = await tx
    .select({ debitKobo: journalLines.debitKobo, creditKobo: journalLines.creditKobo })
    .from(journalLines)
    .where(eq(journalLines.accountId, account.ledgerAccountId));
  const ledgerBalanceKobo = ledgerRows.reduce(
    (sum, row) => sum + row.debitKobo - row.creditKobo,
    0,
  );

  const statementRows = await tx
    .select({
      amountKobo: bankStatementLines.amountKobo,
      reconciledAt: bankStatementLines.reconciledAt,
    })
    .from(bankStatementLines)
    .where(eq(bankStatementLines.bankAccountId, account.id));
  const statementBalanceKobo = statementRows.reduce((sum, row) => sum + row.amountKobo, 0);
  const reconciledKobo = statementRows
    .filter((row) => row.reconciledAt)
    .reduce((sum, row) => sum + row.amountKobo, 0);

  return c.json({
    account,
    ledgerBalanceKobo,
    statementBalanceKobo,
    reconciledKobo,
    differenceKobo: ledgerBalanceKobo - statementBalanceKobo,
  });
});

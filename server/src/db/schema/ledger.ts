import { bigint, boolean, date, index, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { idColumn, timestamps } from './columns.js';
import { schoolIdColumn } from './school.js';

/** Chart of accounts for the school's double-entry ledger. */
export const ledgerAccounts = pgTable(
  'ledger_accounts',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    type: text('type').notNull(),
    active: boolean('active').notNull().default(true),
    ...timestamps(),
  },
  (t) => [uniqueIndex('ledger_accounts_code_idx').on(t.schoolId, t.code)],
);

export const journalEntries = pgTable(
  'journal_entries',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    entryDate: date('entry_date').notNull(),
    reference: text('reference'),
    description: text('description').notNull(),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps(),
  },
  (t) => [index('journal_entries_school_date_idx').on(t.schoolId, t.entryDate)],
);

export const journalLines = pgTable(
  'journal_lines',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    entryId: uuid('entry_id')
      .notNull()
      .references(() => journalEntries.id, { onDelete: 'cascade' }),
    accountId: uuid('account_id')
      .notNull()
      .references(() => ledgerAccounts.id, { onDelete: 'restrict' }),
    debitKobo: bigint('debit_kobo', { mode: 'number' }).notNull().default(0),
    creditKobo: bigint('credit_kobo', { mode: 'number' }).notNull().default(0),
    memo: text('memo'),
    ...timestamps(),
  },
  (t) => [
    index('journal_lines_entry_idx').on(t.entryId),
    index('journal_lines_account_idx').on(t.accountId),
  ],
);

export const ledgerBudgets = pgTable(
  'ledger_budgets',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => ledgerAccounts.id, { onDelete: 'cascade' }),
    period: text('period').notNull(),
    amountKobo: bigint('amount_kobo', { mode: 'number' }).notNull().default(0),
    ...timestamps(),
  },
  (t) => [uniqueIndex('ledger_budgets_scope_idx').on(t.accountId, t.period)],
);

export const bankAccounts = pgTable(
  'bank_accounts',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    ledgerAccountId: uuid('ledger_account_id')
      .notNull()
      .references(() => ledgerAccounts.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    bankName: text('bank_name'),
    accountNumber: text('account_number'),
    ...timestamps(),
  },
  (t) => [index('bank_accounts_school_idx').on(t.schoolId)],
);

export const bankStatementLines = pgTable(
  'bank_statement_lines',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    bankAccountId: uuid('bank_account_id')
      .notNull()
      .references(() => bankAccounts.id, { onDelete: 'cascade' }),
    statementDate: date('statement_date').notNull(),
    description: text('description').notNull(),
    amountKobo: bigint('amount_kobo', { mode: 'number' }).notNull(),
    reference: text('reference'),
    journalEntryId: uuid('journal_entry_id').references(() => journalEntries.id, {
      onDelete: 'set null',
    }),
    reconciledAt: timestamp('reconciled_at', { withTimezone: true }),
    ...timestamps(),
  },
  (t) => [index('bank_statement_lines_bank_idx').on(t.bankAccountId)],
);

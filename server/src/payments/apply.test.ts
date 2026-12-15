import { config } from 'dotenv';
import { sql } from 'drizzle-orm';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { db } from '../db/client.js';
import { applyPaymentResult } from './apply.js';

config({ path: fileURLToPath(new URL('../../../.env', import.meta.url)) });

const rollback = new Error('__rollback__');

describe.skipIf(!process.env.DATABASE_URL)('applyPaymentResult', () => {
  it('credits an invoice once and creates a receipt', async () => {
    try {
      await db.transaction(async (tx) => {
        await tx.execute(sql`select set_config('app.role', 'super_admin', true)`);

        const school = await tx.execute(
          sql`insert into schools (name, slug) values ('Pay Test', ${`pay-${Date.now()}`}) returning id`,
        );
        const schoolId = school.rows[0].id as string;
        await tx.execute(sql`select set_config('app.school_id', ${schoolId}, true)`);

        const user = await tx.execute(
          sql`insert into users (school_id, name) values (${schoolId}, 'Pay Student') returning id`,
        );
        const student = await tx.execute(
          sql`insert into students (school_id, user_id) values (${schoolId}, ${user.rows[0].id}) returning id`,
        );
        const session = await tx.execute(
          sql`insert into academic_sessions (school_id, name) values (${schoolId}, '2026/2027') returning id`,
        );
        const term = await tx.execute(
          sql`insert into terms (school_id, session_id, name) values (${schoolId}, ${session.rows[0].id}, 'first') returning id`,
        );
        const invoice = await tx.execute(
          sql`insert into invoices (school_id, student_id, term_id, invoice_number, total_kobo, balance_kobo)
              values (${schoolId}, ${student.rows[0].id}, ${term.rows[0].id}, 'INV-TEST-1', 10000, 10000) returning id`,
        );
        const invoiceId = invoice.rows[0].id as string;

        await tx.execute(
          sql`insert into payments (school_id, invoice_id, student_id, amount_kobo, internal_reference, provider, status)
              values (${schoolId}, ${invoiceId}, ${student.rows[0].id}, 10000, 'REF-1', 'paystack', 'pending')`,
        );

        const first = await applyPaymentResult(tx, 'paystack', {
          status: 'success',
          amountKobo: 10000,
          currency: 'NGN',
          internalReference: 'REF-1',
          providerReference: 'PS-1',
        });
        expect(first.applied).toBe(true);

        const invoiceRow = await tx.execute(
          sql`select paid_kobo, balance_kobo, status from invoices where id = ${invoiceId}`,
        );
        expect(invoiceRow.rows[0].status).toBe('paid');
        expect(Number(invoiceRow.rows[0].balance_kobo)).toBe(0);

        const receipt = await tx.execute(
          sql`select count(*)::int as n from receipts where school_id = ${schoolId}`,
        );
        expect(receipt.rows[0].n).toBe(1);

        const second = await applyPaymentResult(tx, 'paystack', {
          status: 'success',
          amountKobo: 10000,
          currency: 'NGN',
          internalReference: 'REF-1',
          providerReference: 'PS-1',
        });
        expect(second.applied).toBe(false);

        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    }
  });
});

import { config } from 'dotenv';
import { count, eq } from 'drizzle-orm';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { db } from '../db/client.js';
import { accounts, classes, schools, users } from '../db/schema/index.js';
import { runSetupInTransaction } from './setup.js';

config({ path: fileURLToPath(new URL('../../../.env', import.meta.url)) });

const rollback = new Error('__rollback__');

describe.skipIf(!process.env.DATABASE_URL)('school setup', () => {
  it('creates the school, classes and admin, then rolls back', async () => {
    const stamp = Date.now();
    let schoolId = '';

    try {
      await db.transaction(async (tx) => {
        const result = await runSetupInTransaction(tx, {
          school: { name: `Setup Test ${stamp}` },
          session: { name: '2026/2027' },
          classes: [
            { level: 'JSS1', arms: ['A', 'B'] },
            { level: 'JSS2', arms: ['A'] },
          ],
          subjects: [
            { name: 'Mathematics', code: 'MTH' },
            { name: 'English', code: 'ENG' },
          ],
          admin: {
            name: 'Setup Admin',
            email: `setup${stamp}@example.test`,
            password: 'Password123!',
          },
        });
        schoolId = result.schoolId;

        const [classCount] = await tx
          .select({ value: count() })
          .from(classes)
          .where(eq(classes.schoolId, schoolId));
        const [adminCount] = await tx
          .select({ value: count() })
          .from(users)
          .where(eq(users.schoolId, schoolId));
        const [accountCount] = await tx
          .select({ value: count() })
          .from(accounts)
          .where(eq(accounts.schoolId, schoolId));

        expect(classCount.value).toBe(3);
        expect(adminCount.value).toBe(1);
        expect(accountCount.value).toBe(1);

        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) {
        throw error;
      }
    }

    const [remaining] = await db
      .select({ value: count() })
      .from(schools)
      .where(eq(schools.id, schoolId));
    expect(remaining.value).toBe(0);
  });
});

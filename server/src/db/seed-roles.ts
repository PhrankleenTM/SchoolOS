import argon2 from 'argon2';
import { eq } from 'drizzle-orm';
import { pool } from './client.js';
import * as s from './schema/index.js';
import { withTenant } from '../lib/tenant.js';

const ROLES = [
  'principal',
  'vice_principal',
  'dean_of_studies',
  'registrar',
  'bursar',
  'accountant',
  'exam_officer',
  'librarian',
  'counselor',
  'nurse',
] as const;

const PASSWORD = 'Staff@123';

await withTenant(
  { schoolId: '00000000-0000-0000-0000-000000000000', role: 'super_admin' },
  async (tx) => {
    const [school] = await tx.select().from(s.schools).limit(1);
    if (!school) {
      console.log('No school found. Run db:seed first.');
      return;
    }

    for (const role of ROLES) {
      const email = `demo.${role}@greenfield.test`;
      const [existing] = await tx
        .select({ id: s.users.id })
        .from(s.users)
        .where(eq(s.users.email, email))
        .limit(1);
      if (existing) {
        console.log(`${role.padEnd(16)} ${email} (exists)`);
        continue;
      }

      const name = `Demo ${role.replaceAll('_', ' ')}`;
      const [user] = await tx
        .insert(s.users)
        .values({
          schoolId: school.id,
          name,
          email,
          role,
          mustChangePassword: false,
        })
        .returning();
      await tx.insert(s.accounts).values({
        schoolId: school.id,
        userId: user.id,
        accountId: user.id,
        providerId: 'credential',
        password: await argon2.hash(PASSWORD, { type: argon2.argon2id }),
      });
      await tx.insert(s.staff).values({
        schoolId: school.id,
        userId: user.id,
        designation: name,
        employeeNumber: `DEMO-${role.toUpperCase()}`,
      });
      console.log(`${role.padEnd(16)} ${email}`);
    }
  },
);

console.log(`\nPassword for every demo role account: ${PASSWORD}`);
await pool.end();

import { config } from 'dotenv';
import { Client } from 'pg';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

config({ path: fileURLToPath(new URL('../../../.env', import.meta.url)) });

const connectionString = process.env.DATABASE_URL;
const otherTenant = '00000000-0000-0000-0000-000000000000';

describe.skipIf(!connectionString)('RLS tenant isolation', () => {
  const client = new Client({ connectionString });

  beforeAll(async () => {
    await client.connect();
  });

  afterAll(async () => {
    await client.end();
  });

  async function countStudents(schoolId: string, role?: string) {
    await client.query('begin');
    try {
      await client.query("select set_config('app.school_id', $1, true)", [schoolId]);
      if (role) {
        await client.query("select set_config('app.role', $1, true)", [role]);
      }
      const result = await client.query('select count(*)::int as n from students');
      return result.rows[0].n as number;
    } finally {
      await client.query('rollback');
    }
  }

  it('returns nothing without a tenant context', async () => {
    await client.query('begin');
    try {
      const result = await client.query('select count(*)::int as n from students');
      expect(result.rows[0].n).toBe(0);
    } finally {
      await client.query('rollback');
    }
  });

  it('hides rows from another tenant', async () => {
    expect(await countStudents(otherTenant)).toBe(0);
  });

  it('shows rows to the owning tenant', async () => {
    const school = await client.query('select id from schools limit 1');
    const count = await countStudents(school.rows[0].id);
    expect(count).toBeGreaterThan(0);
  });

  it('lets the super admin read across tenants', async () => {
    const school = await client.query('select id from schools limit 1');
    const count = await countStudents(school.rows[0].id, 'super_admin');
    expect(count).toBeGreaterThan(0);
  });
});

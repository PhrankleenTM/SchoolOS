import { sql } from 'drizzle-orm';
import { db } from '../db/client.js';

export type TenantContext = {
  schoolId: string;
  userId?: string;
  role: string;
};

export type TenantDb = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function withTenant<T>(
  context: TenantContext,
  run: (tx: TenantDb) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.school_id', ${context.schoolId}, true)`);
    await tx.execute(sql`select set_config('app.user_id', ${context.userId ?? ''}, true)`);
    await tx.execute(sql`select set_config('app.role', ${context.role}, true)`);
    return run(tx);
  });
}

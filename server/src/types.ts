import type { auth } from './auth.js';
import type { schools } from './db/schema/index.js';
import type { TenantDb } from './lib/tenant.js';

export type AppEnv = {
  Variables: {
    school?: typeof schools.$inferSelect;
    schoolId?: string;
    session?: typeof auth.$Infer.Session;
    /** Every role on the account: the primary users.role plus any user_roles rows. */
    roles?: string[];
    db: TenantDb;
  };
};

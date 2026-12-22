import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { env } from '../env.js';
import * as schema from './schema/index.js';

export const pool = new Pool({ connectionString: env.DATABASE_URL });
// An idle client can be closed by the database (Neon recycles connections);
// without this handler that emits an unhandled error and crashes the process.
pool.on('error', (error) => {
  console.error('Database pool error', error);
});

export const db = drizzle(pool, { schema });

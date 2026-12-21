import { sql } from 'drizzle-orm';
import { Hono } from 'hono';
import {
  assignments,
  attendanceRecords,
  auditLogs,
  classes,
  guardians,
  invoices,
  payments,
  results,
  scores,
  staff,
  students,
  subjects,
  terms,
  users,
} from '../db/schema/index.js';
import { ADMIN_ROLES } from '../lib/roles.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import type { AppEnv } from '../types.js';

export const exportRoutes = new Hono<AppEnv>();

exportRoutes.use('*', loadSession, tenantDb);

const TABLES = {
  students,
  guardians,
  staff,
  users,
  classes,
  subjects,
  terms,
  invoices,
  payments,
  scores,
  results,
  attendance: attendanceRecords,
  assignments,
  audit_logs: auditLogs,
} as const;

export const EXPORT_ENTITIES = Object.keys(TABLES);

function cell(value: unknown): string {
  const text =
    value instanceof Date
      ? value.toISOString()
      : value !== null && typeof value === 'object'
        ? JSON.stringify(value)
        : String(value ?? '');
  return `"${text.replace(/"/g, '""')}"`;
}

exportRoutes.get('/:entity', requireRole(...ADMIN_ROLES), async (c) => {
  const entity = c.req.param('entity') as keyof typeof TABLES;
  const table = TABLES[entity];
  if (!table) return c.json({ error: 'Unknown export' }, 404);

  const result = await c.get('db').execute(sql`select * from ${table} limit 50000`);
  const rows = (result as unknown as { rows: Record<string, unknown>[] }).rows;
  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

  const csv = [columns, ...rows.map((row) => columns.map((column) => row[column]))]
    .map((line) => line.map(cell).join(','))
    .join('\n');

  c.header('content-type', 'text/csv; charset=utf-8');
  c.header('content-disposition', `attachment; filename="${entity}.csv"`);
  return c.body(csv);
});

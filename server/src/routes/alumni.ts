import { and, asc, count, eq, ilike, isNull, or } from 'drizzle-orm';
import { Hono } from 'hono';
import { classes, classLevels, students, users } from '../db/schema/index.js';
import { loadSession } from '../middleware/session.js';
import { tenantDb } from '../middleware/tenant.js';
import type { AppEnv } from '../types.js';

export const alumniRoutes = new Hono<AppEnv>();

alumniRoutes.use('*', loadSession, tenantDb);

alumniRoutes.get('/', async (c) => {
  const tx = c.get('db');
  const search = c.req.query('search')?.trim();
  const page = Math.max(1, Number(c.req.query('page') ?? 1));
  const pageSize = Math.min(50, Math.max(5, Number(c.req.query('pageSize') ?? 10)));

  const filters = [eq(students.status, 'graduated'), isNull(students.deletedAt)];
  if (search) {
    filters.push(
      or(ilike(users.name, `%${search}%`), ilike(users.regNumber, `%${search}%`))!,
    );
  }
  const where = and(...filters)!;

  const rows = await tx
    .select({
      id: students.id,
      name: users.name,
      regNumber: users.regNumber,
      email: users.email,
      phone: users.phone,
      gender: students.gender,
      admissionDate: students.admissionDate,
      status: students.status,
      className: classes.name,
      levelName: classLevels.name,
    })
    .from(students)
    .innerJoin(users, eq(students.userId, users.id))
    .leftJoin(classes, eq(students.classId, classes.id))
    .leftJoin(classLevels, eq(classes.classLevelId, classLevels.id))
    .where(where)
    .orderBy(asc(users.name))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  const [total] = await tx
    .select({ value: count() })
    .from(students)
    .innerJoin(users, eq(students.userId, users.id))
    .where(where);

  return c.json({ rows, total: total.value, page, pageSize });
});

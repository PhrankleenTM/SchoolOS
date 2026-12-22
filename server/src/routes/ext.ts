import { and, asc, eq, ilike, isNull, or } from 'drizzle-orm';
import { Hono } from 'hono';
import {
  classes,
  classLevels,
  results,
  students,
  users,
} from '../db/schema/index.js';
import { apiKeyAuth } from '../middleware/api-key.js';
import type { AppEnv } from '../types.js';

export const extRoutes = new Hono<AppEnv>();

extRoutes.use('*', apiKeyAuth);

// Read-only surface for school integrations. Writes stay in the app.
extRoutes.get('/students', async (c) => {
  const tx = c.get('db');
  const filters = [isNull(students.deletedAt)];
  const search = c.req.query('search')?.trim();
  const classId = c.req.query('classId');
  if (search) {
    filters.push(or(ilike(users.name, `%${search}%`), ilike(users.regNumber, `%${search}%`))!);
  }
  if (classId) filters.push(eq(students.classId, classId));

  const rows = await tx
    .select({
      id: students.id,
      name: users.name,
      regNumber: users.regNumber,
      status: students.status,
      gender: students.gender,
      classId: students.classId,
      className: classes.name,
      levelName: classLevels.name,
    })
    .from(students)
    .innerJoin(users, eq(students.userId, users.id))
    .leftJoin(classes, eq(students.classId, classes.id))
    .leftJoin(classLevels, eq(classes.classLevelId, classLevels.id))
    .where(and(...filters))
    .orderBy(asc(users.name))
    .limit(100);
  return c.json(rows);
});

extRoutes.get('/classes', async (c) => {
  const rows = await c
    .get('db')
    .select({
      id: classes.id,
      name: classes.name,
      levelName: classLevels.name,
      capacity: classes.capacity,
    })
    .from(classes)
    .innerJoin(classLevels, eq(classes.classLevelId, classLevels.id))
    .orderBy(asc(classLevels.name), asc(classes.name));
  return c.json(rows);
});

extRoutes.get('/results', async (c) => {
  const classId = c.req.query('classId');
  const termId = c.req.query('termId');
  if (!classId || !termId) {
    return c.json({ error: 'classId and termId are required' }, 400);
  }

  const rows = await c
    .get('db')
    .select({
      id: results.id,
      name: users.name,
      regNumber: users.regNumber,
      total: results.total,
      average: results.average,
      position: results.position,
      status: results.status,
      publishedAt: results.publishedAt,
    })
    .from(results)
    .innerJoin(students, eq(results.studentId, students.id))
    .innerJoin(users, eq(students.userId, users.id))
    .where(and(eq(results.classId, classId), eq(results.termId, termId)))
    .orderBy(asc(results.position));
  return c.json(rows);
});

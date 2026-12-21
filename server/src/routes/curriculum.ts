import { and, asc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { classLevels, curriculumTopics, subjects, terms } from '../db/schema/index.js';
import { ACADEMIC_ROLES } from '../lib/roles.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import type { AppEnv } from '../types.js';

export const curriculumRoutes = new Hono<AppEnv>();

curriculumRoutes.use('*', loadSession, tenantDb);

const topicInput = z.object({
  classLevelId: z.string().uuid(),
  subjectId: z.string().uuid(),
  termId: z.string().uuid(),
  week: z.number().int().min(1).max(40).default(1),
  topic: z.string().min(2).max(200),
  objectives: z.string().max(4000).optional(),
  notes: z.string().max(2000).optional(),
});

const topicSelect = {
  id: curriculumTopics.id,
  classLevelId: curriculumTopics.classLevelId,
  levelName: classLevels.name,
  subjectId: curriculumTopics.subjectId,
  subjectName: subjects.name,
  termId: curriculumTopics.termId,
  termName: terms.name,
  week: curriculumTopics.week,
  topic: curriculumTopics.topic,
  objectives: curriculumTopics.objectives,
  notes: curriculumTopics.notes,
  status: curriculumTopics.status,
};

curriculumRoutes.get('/', async (c) => {
  const filters = [];
  const classLevelId = c.req.query('classLevelId');
  const subjectId = c.req.query('subjectId');
  const termId = c.req.query('termId');
  if (classLevelId) filters.push(eq(curriculumTopics.classLevelId, classLevelId));
  if (subjectId) filters.push(eq(curriculumTopics.subjectId, subjectId));
  if (termId) filters.push(eq(curriculumTopics.termId, termId));

  const rows = await c
    .get('db')
    .select(topicSelect)
    .from(curriculumTopics)
    .innerJoin(classLevels, eq(curriculumTopics.classLevelId, classLevels.id))
    .innerJoin(subjects, eq(curriculumTopics.subjectId, subjects.id))
    .innerJoin(terms, eq(curriculumTopics.termId, terms.id))
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(asc(curriculumTopics.week), asc(curriculumTopics.topic));
  return c.json(rows);
});

curriculumRoutes.post('/', requireRole(...ACADEMIC_ROLES), async (c) => {
  const parsed = topicInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [row] = await c
    .get('db')
    .insert(curriculumTopics)
    .values({ schoolId: c.get('schoolId')!, ...parsed.data })
    .returning();
  return c.json(row, 201);
});

curriculumRoutes.patch('/:id', requireRole(...ACADEMIC_ROLES), async (c) => {
  const parsed = z
    .object({
      week: z.number().int().min(1).max(40).optional(),
      topic: z.string().min(2).max(200).optional(),
      objectives: z.string().max(4000).optional(),
      notes: z.string().max(2000).optional(),
      status: z.enum(['planned', 'covered']).optional(),
    })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [row] = await c
    .get('db')
    .update(curriculumTopics)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(curriculumTopics.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json(row);
});

curriculumRoutes.delete('/:id', requireRole(...ACADEMIC_ROLES), async (c) => {
  const [row] = await c
    .get('db')
    .delete(curriculumTopics)
    .where(eq(curriculumTopics.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

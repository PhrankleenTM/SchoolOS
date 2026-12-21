import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { classes, classLevels, lessonPlans, subjects, terms, users } from '../db/schema/index.js';
import { ADMIN_ROLES, hasRole, isTeacherScoped, TEACHING_ROLES } from '../lib/roles.js';
import { teacherClassIds } from '../lib/teacher-scope.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import type { AppEnv } from '../types.js';

export const lessonsRoutes = new Hono<AppEnv>();

lessonsRoutes.use('*', loadSession, tenantDb);

const lessonInput = z.object({
  classId: z.string().uuid(),
  subjectId: z.string().uuid(),
  termId: z.string().uuid(),
  week: z.number().int().min(1).max(40).default(1),
  topic: z.string().min(2).max(200),
  objectives: z.string().max(4000).optional(),
  activities: z.string().max(4000).optional(),
  materials: z.string().max(2000).optional(),
  assessment: z.string().max(2000).optional(),
  notes: z.string().max(2000).optional(),
  status: z.enum(['draft', 'approved']).optional(),
});

const lessonSelect = {
  id: lessonPlans.id,
  classId: lessonPlans.classId,
  className: classes.name,
  levelName: classLevels.name,
  subjectId: lessonPlans.subjectId,
  subjectName: subjects.name,
  termId: lessonPlans.termId,
  termName: terms.name,
  teacherId: lessonPlans.teacherId,
  teacherName: users.name,
  week: lessonPlans.week,
  topic: lessonPlans.topic,
  objectives: lessonPlans.objectives,
  activities: lessonPlans.activities,
  materials: lessonPlans.materials,
  assessment: lessonPlans.assessment,
  notes: lessonPlans.notes,
  status: lessonPlans.status,
  createdAt: lessonPlans.createdAt,
};

lessonsRoutes.get('/', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const filters = [];
  const classId = c.req.query('classId');
  const subjectId = c.req.query('subjectId');
  const termId = c.req.query('termId');
  if (classId) filters.push(eq(lessonPlans.classId, classId));
  if (subjectId) filters.push(eq(lessonPlans.subjectId, subjectId));
  if (termId) filters.push(eq(lessonPlans.termId, termId));
  if (isTeacherScoped(c.get('roles') ?? session.user.role)) {
    filters.push(inArray(lessonPlans.classId, await teacherClassIds(tx, session.user.id)));
  }

  const rows = await tx
    .select(lessonSelect)
    .from(lessonPlans)
    .innerJoin(classes, eq(lessonPlans.classId, classes.id))
    .innerJoin(classLevels, eq(classes.classLevelId, classLevels.id))
    .innerJoin(subjects, eq(lessonPlans.subjectId, subjects.id))
    .innerJoin(terms, eq(lessonPlans.termId, terms.id))
    .leftJoin(users, eq(lessonPlans.teacherId, users.id))
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(asc(lessonPlans.week), desc(lessonPlans.createdAt));

  return c.json(rows);
});

lessonsRoutes.post('/', requireRole(...TEACHING_ROLES), async (c) => {
  const parsed = lessonInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const session = c.get('session')!;
  const roles = c.get('roles') ?? session.user.role ?? '';
  const { status, ...input } = parsed.data;

  if (isTeacherScoped(roles)) {
    const classIds = await teacherClassIds(tx, session.user.id);
    if (!classIds.includes(input.classId)) {
      return c.json({ error: 'Forbidden' }, 403);
    }
  }

  const [row] = await tx
    .insert(lessonPlans)
    .values({
      schoolId: c.get('schoolId')!,
      ...input,
      teacherId: session.user.id,
      status: status === 'approved' && hasRole(roles, ADMIN_ROLES) ? 'approved' : 'draft',
    })
    .returning();
  return c.json(row, 201);
});

lessonsRoutes.patch('/:id', requireRole(...TEACHING_ROLES), async (c) => {
  const parsed = lessonInput.partial().safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const session = c.get('session')!;
  const roles = c.get('roles') ?? session.user.role ?? '';
  const [existing] = await tx
    .select()
    .from(lessonPlans)
    .where(eq(lessonPlans.id, c.req.param('id')))
    .limit(1);
  if (!existing) return c.json({ error: 'Not found' }, 404);

  const isAdmin = hasRole(roles, ADMIN_ROLES);
  if (existing.teacherId !== session.user.id && !isAdmin) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  const { status, ...changes } = parsed.data;
  const [row] = await tx
    .update(lessonPlans)
    .set({
      ...changes,
      ...(status
        ? { status: status === 'approved' && !isAdmin ? existing.status : status }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(lessonPlans.id, existing.id))
    .returning();
  return c.json(row);
});

lessonsRoutes.delete('/:id', requireRole(...TEACHING_ROLES), async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const roles = c.get('roles') ?? session.user.role ?? '';
  const [existing] = await tx
    .select()
    .from(lessonPlans)
    .where(eq(lessonPlans.id, c.req.param('id')))
    .limit(1);
  if (!existing) return c.json({ error: 'Not found' }, 404);
  if (existing.teacherId !== session.user.id && !hasRole(roles, ADMIN_ROLES)) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  await tx.delete(lessonPlans).where(eq(lessonPlans.id, existing.id));
  return c.json({ ok: true });
});

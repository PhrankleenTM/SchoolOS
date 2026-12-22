import { and, desc, eq, inArray } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  classes,
  classLevels,
  courseMaterials,
  students,
  subjects,
  terms,
  users,
} from '../db/schema/index.js';
import { resolveChild } from '../lib/portal.js';
import { ADMIN_ROLES, hasRole, isTeacherScoped, TEACHING_ROLES } from '../lib/roles.js';
import { teacherClassIds } from '../lib/teacher-scope.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import type { AppEnv } from '../types.js';

export const materialsRoutes = new Hono<AppEnv>();

materialsRoutes.use('*', loadSession, tenantDb);

const materialInput = z.object({
  classId: z.string().uuid(),
  subjectId: z.string().uuid(),
  termId: z.string().uuid(),
  title: z.string().trim().min(2).max(160),
  body: z.string().max(5000).optional(),
  linkUrl: z.string().url().max(500).optional(),
  kind: z.enum(['note', 'link', 'video']).default('note'),
  published: z.boolean().optional(),
});

const materialSelect = {
  id: courseMaterials.id,
  classId: courseMaterials.classId,
  className: classes.name,
  levelName: classLevels.name,
  subjectId: courseMaterials.subjectId,
  subjectName: subjects.name,
  termId: courseMaterials.termId,
  termName: terms.name,
  title: courseMaterials.title,
  body: courseMaterials.body,
  linkUrl: courseMaterials.linkUrl,
  kind: courseMaterials.kind,
  published: courseMaterials.published,
  createdBy: courseMaterials.createdBy,
  creatorName: users.name,
  createdAt: courseMaterials.createdAt,
};

materialsRoutes.get('/', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const filters = [];
  const classId = c.req.query('classId');
  const subjectId = c.req.query('subjectId');
  const termId = c.req.query('termId');
  if (classId) filters.push(eq(courseMaterials.classId, classId));
  if (subjectId) filters.push(eq(courseMaterials.subjectId, subjectId));
  if (termId) filters.push(eq(courseMaterials.termId, termId));
  if (isTeacherScoped(c.get('roles') ?? session.user.role)) {
    filters.push(inArray(courseMaterials.classId, await teacherClassIds(tx, session.user.id)));
  }

  const rows = await tx
    .select(materialSelect)
    .from(courseMaterials)
    .innerJoin(classes, eq(courseMaterials.classId, classes.id))
    .innerJoin(classLevels, eq(classes.classLevelId, classLevels.id))
    .innerJoin(subjects, eq(courseMaterials.subjectId, subjects.id))
    .innerJoin(terms, eq(courseMaterials.termId, terms.id))
    .leftJoin(users, eq(courseMaterials.createdBy, users.id))
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(desc(courseMaterials.createdAt));
  return c.json(rows);
});

materialsRoutes.get('/me', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const resolved = await resolveChild(tx, session.user, c.req.query('studentId'));
  if ('error' in resolved) return c.json({ error: resolved.error }, 403);

  const [student] = await tx
    .select({ classId: students.classId })
    .from(students)
    .where(eq(students.id, resolved.child.studentId))
    .limit(1);
  if (!student?.classId) return c.json({ child: resolved.child, materials: [] });

  const subjectId = c.req.query('subjectId');
  const filters = [
    eq(courseMaterials.classId, student.classId),
    eq(courseMaterials.published, true),
  ];
  if (subjectId) filters.push(eq(courseMaterials.subjectId, subjectId));

  const rows = await tx
    .select(materialSelect)
    .from(courseMaterials)
    .innerJoin(classes, eq(courseMaterials.classId, classes.id))
    .innerJoin(classLevels, eq(classes.classLevelId, classLevels.id))
    .innerJoin(subjects, eq(courseMaterials.subjectId, subjects.id))
    .innerJoin(terms, eq(courseMaterials.termId, terms.id))
    .leftJoin(users, eq(courseMaterials.createdBy, users.id))
    .where(and(...filters))
    .orderBy(desc(courseMaterials.createdAt));

  return c.json({ child: resolved.child, materials: rows });
});

materialsRoutes.post('/', requireRole(...TEACHING_ROLES), async (c) => {
  const parsed = materialInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const session = c.get('session')!;
  const roles = c.get('roles') ?? session.user.role ?? '';
  if (isTeacherScoped(roles)) {
    const classIds = await teacherClassIds(tx, session.user.id);
    if (!classIds.includes(parsed.data.classId)) {
      return c.json({ error: 'Forbidden' }, 403);
    }
  }

  const [row] = await tx
    .insert(courseMaterials)
    .values({
      schoolId: c.get('schoolId')!,
      ...parsed.data,
      createdBy: session.user.id,
    })
    .returning();
  return c.json(row, 201);
});

materialsRoutes.patch('/:id', requireRole(...TEACHING_ROLES), async (c) => {
  const parsed = materialInput.partial().safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const session = c.get('session')!;
  const roles = c.get('roles') ?? session.user.role ?? '';
  const [existing] = await tx
    .select({ id: courseMaterials.id, createdBy: courseMaterials.createdBy })
    .from(courseMaterials)
    .where(eq(courseMaterials.id, c.req.param('id')))
    .limit(1);
  if (!existing) return c.json({ error: 'Not found' }, 404);
  if (existing.createdBy !== session.user.id && !hasRole(roles, ADMIN_ROLES)) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  const [row] = await tx
    .update(courseMaterials)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(courseMaterials.id, existing.id))
    .returning();
  return c.json(row);
});

materialsRoutes.delete('/:id', requireRole(...TEACHING_ROLES), async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const roles = c.get('roles') ?? session.user.role ?? '';
  const [existing] = await tx
    .select({ id: courseMaterials.id, createdBy: courseMaterials.createdBy })
    .from(courseMaterials)
    .where(eq(courseMaterials.id, c.req.param('id')))
    .limit(1);
  if (!existing) return c.json({ error: 'Not found' }, 404);
  if (existing.createdBy !== session.user.id && !hasRole(roles, ADMIN_ROLES)) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  await tx.delete(courseMaterials).where(eq(courseMaterials.id, existing.id));
  return c.json({ ok: true });
});

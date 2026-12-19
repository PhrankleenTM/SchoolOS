import { desc, eq, inArray } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { announcements, notifications, students, users } from '../db/schema/index.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import { ADMIN_ROLES, roleList, TEACHING_ROLES } from '../lib/roles.js';
import type { AppEnv } from '../types.js';

export const announcementsRoutes = new Hono<AppEnv>();

announcementsRoutes.use('*', loadSession, tenantDb);

const input = z.object({
  title: z.string().min(2).max(160),
  body: z.string().min(1).max(5000),
  audience: z.enum(['all', 'class', 'staff', 'parents', 'students']).default('all'),
  classId: z.string().uuid().optional(),
});

announcementsRoutes.get('/', async (c) => {
  const rows = await c
    .get('db')
    .select({
      id: announcements.id,
      title: announcements.title,
      body: announcements.body,
      audience: announcements.audience,
      classId: announcements.classId,
      publishedAt: announcements.publishedAt,
      createdAt: announcements.createdAt,
      authorName: users.name,
    })
    .from(announcements)
    .leftJoin(users, eq(announcements.createdBy, users.id))
    .orderBy(desc(announcements.createdAt));
  return c.json(rows);
});

announcementsRoutes.get('/feed', async (c) => {
  const session = c.get('session')!;
  const roles = roleList(c.get('roles') ?? session.user.role);
  const tx = c.get('db');

  const isStaff = roles.some((role) => role !== 'student' && role !== 'parent');
  const audiences: Array<'all' | 'class' | 'staff' | 'parents' | 'students'> = isStaff
    ? ['all', 'staff']
    : roles.includes('parent')
      ? ['all', 'parents']
      : ['all', 'students'];

  const [student] = await tx
    .select({ classId: students.classId })
    .from(students)
    .where(eq(students.userId, session.user.id))
    .limit(1);

  const rows = await tx
    .select({
      id: announcements.id,
      title: announcements.title,
      body: announcements.body,
      audience: announcements.audience,
      createdAt: announcements.createdAt,
    })
    .from(announcements)
    .where(inArray(announcements.audience, audiences))
    .orderBy(desc(announcements.createdAt))
    .limit(20);

  const classRows = student?.classId
    ? await tx
        .select({
          id: announcements.id,
          title: announcements.title,
          body: announcements.body,
          audience: announcements.audience,
          createdAt: announcements.createdAt,
        })
        .from(announcements)
        .where(eq(announcements.classId, student.classId))
        .orderBy(desc(announcements.createdAt))
        .limit(20)
    : [];

  const merged = new Map([...rows, ...classRows].map((row) => [row.id, row]));
  return c.json(
    [...merged.values()].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    ),
  );
});

announcementsRoutes.post('/', requireRole(...TEACHING_ROLES), async (c) => {
  const parsed = input.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;
  const session = c.get('session')!;

  const [row] = await tx
    .insert(announcements)
    .values({
      schoolId,
      ...parsed.data,
      createdBy: session.user.id,
      publishedAt: new Date(),
    })
    .returning();

  const recipients = await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.schoolId, schoolId));

  if (recipients.length > 0) {
    await tx.insert(notifications).values(
      recipients.map((user) => ({
        schoolId,
        userId: user.id,
        title: parsed.data.title,
        body: parsed.data.body.slice(0, 200),
      })),
    );
  }

  return c.json(row, 201);
});

announcementsRoutes.delete('/:id', requireRole(...ADMIN_ROLES), async (c) => {
  const [row] = await c
    .get('db')
    .delete(announcements)
    .where(eq(announcements.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

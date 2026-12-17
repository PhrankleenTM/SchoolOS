import { and, desc, eq, isNull } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  guardians,
  messageLog,
  messageTemplates,
  notifications,
  studentGuardians,
  students,
  users,
} from '../db/schema/index.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import { sendEmail, sendSms } from '../lib/messaging.js';
import { hasFeature, requireFeature } from '../lib/features.js';
import { ADMIN_ROLES, TEACHING_ROLES } from '../lib/roles.js';
import type { AppEnv } from '../types.js';

export const communicationsRoutes = new Hono<AppEnv>();

communicationsRoutes.use('*', loadSession, tenantDb);
communicationsRoutes.use('*', requireFeature('communications'));

const CHANNELS = ['sms', 'email', 'in_app'] as const;
const ROLES = [
  'school_admin',
  'principal',
  'vice_principal',
  'dean_of_studies',
  'registrar',
  'bursar',
  'accountant',
  'exam_officer',
  'teacher',
  'librarian',
  'counselor',
  'nurse',
  'student',
  'parent',
] as const;

const templateInput = z.object({
  name: z.string().min(2).max(80),
  channel: z.enum(CHANNELS),
  subject: z.string().max(160).optional(),
  body: z.string().min(1).max(2000),
});

const sendInput = z.object({
  channel: z.enum(CHANNELS),
  audience: z.enum(['class', 'role', 'all']),
  classId: z.string().uuid().optional(),
  role: z.enum(ROLES).optional(),
  subject: z.string().max(160).optional(),
  body: z.string().min(1).max(2000),
});

type Recipient = {
  userId: string | null;
  name: string;
  phone: string | null;
  email: string | null;
};

communicationsRoutes.get('/templates', requireRole(...TEACHING_ROLES), async (c) => {
  const rows = await c.get('db').select().from(messageTemplates).orderBy(messageTemplates.name);
  return c.json(rows);
});

communicationsRoutes.post('/templates', requireRole(...ADMIN_ROLES), async (c) => {
  const parsed = templateInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  try {
    const [row] = await c
      .get('db')
      .insert(messageTemplates)
      .values({ schoolId: c.get('schoolId')!, ...parsed.data })
      .returning();
    return c.json(row, 201);
  } catch {
    return c.json({ error: 'A template with that name already exists' }, 409);
  }
});

communicationsRoutes.delete('/templates/:id', requireRole(...ADMIN_ROLES), async (c) => {
  const [row] = await c
    .get('db')
    .delete(messageTemplates)
    .where(eq(messageTemplates.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

communicationsRoutes.get('/log', requireRole(...TEACHING_ROLES), async (c) => {
  const limit = Math.min(100, Math.max(5, Number(c.req.query('limit') ?? 30)));
  const rows = await c
    .get('db')
    .select({
      id: messageLog.id,
      channel: messageLog.channel,
      recipient: messageLog.recipient,
      recipientName: messageLog.recipientName,
      subject: messageLog.subject,
      status: messageLog.status,
      provider: messageLog.provider,
      error: messageLog.error,
      sentAt: messageLog.sentAt,
      createdAt: messageLog.createdAt,
      sentByName: users.name,
    })
    .from(messageLog)
    .leftJoin(users, eq(messageLog.sentBy, users.id))
    .orderBy(desc(messageLog.createdAt))
    .limit(limit);
  return c.json(rows);
});

communicationsRoutes.post('/send', requireRole(...TEACHING_ROLES), async (c) => {
  const parsed = sendInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const input = parsed.data;
  if (input.audience === 'class' && !input.classId) {
    return c.json({ error: 'classId is required for a class audience' }, 400);
  }
  if (input.audience === 'role' && !input.role) {
    return c.json({ error: 'role is required for a role audience' }, 400);
  }

  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;
  const session = c.get('session')!;

  if (input.channel === 'sms' && !(await hasFeature(tx, 'sms_notifications'))) {
    return c.json({ error: 'SMS is disabled for this school' }, 400);
  }

  const recipients = new Map<string, Recipient>();
  const add = (recipient: Recipient) => {
    const key = recipient.userId ?? recipient.phone ?? recipient.email;
    if (key && !recipients.has(key)) recipients.set(key, recipient);
  };

  if (input.audience === 'class') {
    const studentRows = await tx
      .select({
        userId: users.id,
        name: users.name,
        phone: users.phone,
        email: users.email,
      })
      .from(students)
      .innerJoin(users, eq(students.userId, users.id))
      .where(and(eq(students.classId, input.classId!), isNull(students.deletedAt)));
    for (const row of studentRows) add(row);

    const guardianRows = await tx
      .select({
        userId: guardians.userId,
        firstName: guardians.firstName,
        lastName: guardians.lastName,
        phone: guardians.phone,
        email: guardians.email,
      })
      .from(guardians)
      .innerJoin(studentGuardians, eq(studentGuardians.guardianId, guardians.id))
      .innerJoin(students, eq(studentGuardians.studentId, students.id))
      .where(and(eq(students.classId, input.classId!), isNull(students.deletedAt)));
    for (const row of guardianRows) {
      add({
        userId: row.userId,
        name: `${row.firstName} ${row.lastName}`,
        phone: row.phone,
        email: row.email,
      });
    }
  } else if (input.audience === 'role') {
    const rows = await tx
      .select({ userId: users.id, name: users.name, phone: users.phone, email: users.email })
      .from(users)
      .where(and(eq(users.role, input.role!), isNull(users.deletedAt)));
    for (const row of rows) add(row);
  } else {
    const rows = await tx
      .select({ userId: users.id, name: users.name, phone: users.phone, email: users.email })
      .from(users)
      .where(isNull(users.deletedAt));
    for (const row of rows) add(row);
  }

  const list = [...recipients.values()];
  if (list.length === 0) {
    return c.json({ sent: 0, queued: 0, failed: 0, skipped: 0, recipients: 0 });
  }
  if (list.length > 500) {
    return c.json({ error: 'Send to at most 500 recipients at a time' }, 400);
  }

  const counts = { sent: 0, queued: 0, failed: 0, skipped: 0 };

  for (const recipient of list) {
    if (input.channel === 'in_app') {
      if (!recipient.userId) {
        counts.skipped += 1;
        continue;
      }
      await tx.insert(notifications).values({
        schoolId,
        userId: recipient.userId,
        title: input.subject ?? 'Message from the school',
        body: input.body,
      });
      await tx.insert(messageLog).values({
        schoolId,
        channel: 'in_app',
        recipient: recipient.userId,
        recipientName: recipient.name,
        subject: input.subject,
        body: input.body,
        status: 'sent',
        provider: 'in_app',
        sentBy: session.user.id,
        sentAt: new Date(),
      });
      counts.sent += 1;
      continue;
    }

    const address = input.channel === 'sms' ? recipient.phone : recipient.email;
    if (!address) {
      counts.skipped += 1;
      continue;
    }

    const result =
      input.channel === 'sms'
        ? await sendSms(address, input.body)
        : await sendEmail(address, input.subject ?? 'Message from the school', input.body);
    counts[result.status] += 1;

    await tx.insert(messageLog).values({
      schoolId,
      channel: input.channel,
      recipient: address,
      recipientName: recipient.name,
      subject: input.subject,
      body: input.body,
      status: result.status,
      provider: result.provider,
      providerReference: result.reference,
      error: result.error,
      sentBy: session.user.id,
      sentAt: result.status === 'sent' ? new Date() : null,
    });
  }

  return c.json({ ...counts, recipients: list.length });
});

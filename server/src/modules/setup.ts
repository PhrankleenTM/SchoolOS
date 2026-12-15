import argon2 from 'argon2';
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/client.js';
import {
  academicSessions,
  accounts,
  assessmentTypes,
  classes,
  classLevels,
  classSubjects,
  gradingScaleRanges,
  gradingScales,
  schoolFeatures,
  schools,
  subjects,
  terms,
  users,
} from '../db/schema/index.js';
import type { TenantDb } from '../lib/tenant.js';

export const setupSchema = z.object({
  school: z.object({
    name: z.string().min(2).max(160),
    motto: z.string().max(200).optional(),
    address: z.string().max(300).optional(),
    phone: z.string().max(40).optional(),
    email: z.string().email().optional(),
  }),
  session: z.object({ name: z.string().min(4).max(40) }),
  classes: z
    .array(
      z.object({
        level: z.string().min(1).max(40),
        arms: z.array(z.string().min(1).max(10)).min(1),
      }),
    )
    .min(1),
  subjects: z
    .array(z.object({ name: z.string().min(2).max(120), code: z.string().min(2).max(20) }))
    .min(1),
  admin: z.object({
    name: z.string().min(2).max(160),
    email: z.string().email(),
    password: z.string().min(8).max(128),
  }),
});

export type SetupInput = z.infer<typeof setupSchema>;

const FEATURES = [
  'cbt',
  'fees',
  'parent_portal',
  'report_cards',
  'sms_notifications',
  'custom_branding',
];

const GRADES = [
  { min: 75, max: 100, grade: 'A1', remark: 'Excellent' },
  { min: 70, max: 74, grade: 'B2', remark: 'Very good' },
  { min: 65, max: 69, grade: 'B3', remark: 'Good' },
  { min: 60, max: 64, grade: 'C4', remark: 'Credit' },
  { min: 55, max: 59, grade: 'C5', remark: 'Credit' },
  { min: 50, max: 54, grade: 'C6', remark: 'Credit' },
  { min: 45, max: 49, grade: 'D7', remark: 'Pass' },
  { min: 40, max: 44, grade: 'E8', remark: 'Pass' },
  { min: 0, max: 39, grade: 'F9', remark: 'Fail' },
];

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export async function runSetupInTransaction(
  tx: TenantDb,
  input: SetupInput,
): Promise<{ schoolId: string }> {
  await tx.execute(sql`select set_config('app.role', 'super_admin', true)`);

  const base = slugify(input.school.name) || 'school';
  const [clash] = await tx
    .select({ id: schools.id })
    .from(schools)
    .where(eq(schools.slug, base))
    .limit(1);
  const slug = clash ? `${base}-${Math.random().toString(36).slice(2, 6)}` : base;

  const [school] = await tx
    .insert(schools)
    .values({
      name: input.school.name,
      slug,
      motto: input.school.motto,
      address: input.school.address,
      phone: input.school.phone,
      email: input.school.email,
    })
    .returning();

  await tx.execute(sql`select set_config('app.school_id', ${school.id}, true)`);

  await tx
    .insert(schoolFeatures)
    .values(FEATURES.map((feature) => ({ schoolId: school.id, feature, enabled: true })));

  const [session] = await tx
    .insert(academicSessions)
    .values({ schoolId: school.id, name: input.session.name, isCurrent: true })
    .returning();

  await tx.insert(terms).values([
    { schoolId: school.id, sessionId: session.id, name: 'first', isCurrent: true },
    { schoolId: school.id, sessionId: session.id, name: 'second' },
    { schoolId: school.id, sessionId: session.id, name: 'third' },
  ]);

  const levelRows = await tx
    .insert(classLevels)
    .values(
      input.classes.map((level, index) => ({
        schoolId: school.id,
        name: level.level,
        orderIndex: index,
      })),
    )
    .returning();

  const classRows = await tx
    .insert(classes)
    .values(
      input.classes.flatMap((level, index) =>
        level.arms.map((arm) => ({
          schoolId: school.id,
          classLevelId: levelRows[index].id,
          name: arm,
        })),
      ),
    )
    .returning();

  const subjectRows = await tx
    .insert(subjects)
    .values(
      input.subjects.map((subject) => ({
        schoolId: school.id,
        name: subject.name,
        code: subject.code.toUpperCase(),
      })),
    )
    .returning();

  await tx.insert(classSubjects).values(
    classRows.flatMap((klass) =>
      subjectRows.map((subject) => ({
        schoolId: school.id,
        classId: klass.id,
        subjectId: subject.id,
      })),
    ),
  );

  const [scale] = await tx
    .insert(gradingScales)
    .values({ schoolId: school.id, name: 'WAEC', isDefault: true })
    .returning();

  await tx.insert(gradingScaleRanges).values(
    GRADES.map((range, index) => ({
      schoolId: school.id,
      gradingScaleId: scale.id,
      minScore: range.min,
      maxScore: range.max,
      grade: range.grade,
      remark: range.remark,
      orderIndex: index,
    })),
  );

  await tx.insert(assessmentTypes).values([
    { schoolId: school.id, name: 'CA1', maxScore: 20, orderIndex: 1 },
    { schoolId: school.id, name: 'CA2', maxScore: 20, orderIndex: 2 },
    { schoolId: school.id, name: 'Exam', maxScore: 60, orderIndex: 3, isExam: true },
  ]);

  const [admin] = await tx
    .insert(users)
    .values({
      schoolId: school.id,
      name: input.admin.name,
      email: input.admin.email,
      role: 'school_admin',
    })
    .returning();

  await tx.insert(accounts).values({
    schoolId: school.id,
    userId: admin.id,
    accountId: admin.id,
    providerId: 'credential',
    password: await argon2.hash(input.admin.password, { type: argon2.argon2id }),
  });

  return { schoolId: school.id };
}

export async function runSetup(input: SetupInput): Promise<{ schoolId: string }> {
  return db.transaction((tx) => runSetupInTransaction(tx, input));
}

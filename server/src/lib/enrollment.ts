import argon2 from 'argon2';
import { and, count, eq, or } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import {
  accounts,
  guardians,
  schools,
  studentGuardians,
  students,
  terms,
  users,
} from '../db/schema/index.js';
import { ensureTermInvoice } from './billing.js';
import type { TenantDb } from './tenant.js';

export type GuardianInput = {
  firstName: string;
  lastName: string;
  phone?: string;
  email?: string;
  relationship?: string;
  address?: string;
  isPrimary?: boolean;
};

export type EnrollmentInput = {
  name: string;
  regNumber?: string;
  classId?: string;
  gender?: 'male' | 'female' | 'other';
  dateOfBirth?: string;
  admissionDate?: string;
  phone?: string;
  email?: string;
  guardians?: GuardianInput[];
  termId?: string;
  createInvoice?: boolean;
};

export async function nextRegNumber(
  tx: TenantDb,
  schoolId: string,
  reserved: Set<string> = new Set(),
): Promise<string> {
  const [school] = await tx
    .select({ slug: schools.slug })
    .from(schools)
    .where(eq(schools.id, schoolId))
    .limit(1);
  const prefix = (school?.slug ?? 'SCH').slice(0, 3).toUpperCase();
  const year = new Date().getFullYear();
  const [row] = await tx
    .select({ value: count() })
    .from(students)
    .where(eq(students.schoolId, schoolId));
  let sequence = (row?.value ?? 0) + 1;

  for (;;) {
    const candidate = `${prefix}/${year}/${String(sequence).padStart(4, '0')}`;
    if (reserved.has(candidate.toUpperCase())) {
      sequence += 1;
      continue;
    }
    const [clash] = await tx
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.schoolId, schoolId), eq(users.regNumber, candidate)))
      .limit(1);
    if (!clash) return candidate;
    sequence += 1;
  }
}

async function linkGuardian(
  tx: TenantDb,
  schoolId: string,
  studentId: string,
  input: GuardianInput,
) {
  const matches = [
    ...(input.phone ? [eq(guardians.phone, input.phone)] : []),
    ...(input.email ? [eq(guardians.email, input.email)] : []),
  ];

  let guardian;
  if (matches.length > 0) {
    [guardian] = await tx
      .select()
      .from(guardians)
      .where(and(eq(guardians.schoolId, schoolId), or(...matches)))
      .limit(1);
  }

  if (!guardian) {
    [guardian] = await tx
      .insert(guardians)
      .values({
        schoolId,
        firstName: input.firstName,
        lastName: input.lastName,
        phone: input.phone,
        email: input.email,
        relationship: input.relationship,
        address: input.address,
      })
      .returning();
  }

  await tx
    .insert(studentGuardians)
    .values({
      schoolId,
      studentId,
      guardianId: guardian.id,
      isPrimary: input.isPrimary ?? false,
    })
    .onConflictDoNothing();

  return guardian;
}

export type EnrollmentResult =
  | { error: string }
  | {
      student: typeof students.$inferSelect;
      user: typeof users.$inferSelect;
      guardians: (typeof guardians.$inferSelect)[];
      invoice: Awaited<ReturnType<typeof ensureTermInvoice>>;
      tempPassword: string;
    };

/**
 * One transaction that creates the student's user, student row, credential
 * account, guardian links and (optionally) the term invoice.
 */
export async function enrollStudent(
  tx: TenantDb,
  schoolId: string,
  input: EnrollmentInput,
): Promise<EnrollmentResult> {
  const regNumber = input.regNumber ?? (await nextRegNumber(tx, schoolId));
  const tempPassword = `Temp-${randomBytes(5).toString('base64url')}`;
  const hash = await argon2.hash(tempPassword, { type: argon2.argon2id });

  let termId = input.termId;
  if (input.createInvoice && !termId) {
    const [currentTerm] = await tx
      .select({ id: terms.id })
      .from(terms)
      .where(eq(terms.isCurrent, true))
      .limit(1);
    if (!currentTerm) return { error: 'There is no current term to invoice' };
    termId = currentTerm.id;
  }

  const result = await tx.transaction(async (nested) => {
    const [user] = await nested
      .insert(users)
      .values({
        schoolId,
        name: input.name,
        regNumber,
        username: regNumber.toUpperCase(),
        displayUsername: regNumber,
        email: input.email,
        phone: input.phone,
        role: 'student',
        mustChangePassword: true,
      })
      .returning();

    const [student] = await nested
      .insert(students)
      .values({
        schoolId,
        userId: user.id,
        classId: input.classId,
        gender: input.gender,
        dateOfBirth: input.dateOfBirth,
        admissionDate: input.admissionDate,
      })
      .returning();

    await nested.insert(accounts).values({
      schoolId,
      userId: user.id,
      accountId: user.id,
      providerId: 'credential',
      password: hash,
    });

    const linkedGuardians = [];
    for (const guardian of input.guardians ?? []) {
      linkedGuardians.push(await linkGuardian(nested, schoolId, student.id, guardian));
    }

    const invoice =
      input.createInvoice && termId
        ? await ensureTermInvoice(nested, {
            schoolId,
            studentId: student.id,
            classId: input.classId,
            termId,
          })
        : null;

    return { student, user, guardians: linkedGuardians, invoice };
  });

  return { ...result, tempPassword };
}

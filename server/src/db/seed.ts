import argon2 from 'argon2';
import { eq, sql } from 'drizzle-orm';
import { withTenant } from '../lib/tenant.js';
import { db, pool } from './client.js';
import * as s from './schema/index.js';

const SUBJECTS = [
  { name: 'Mathematics', code: 'MTH' },
  { name: 'English Language', code: 'ENG' },
  { name: 'Basic Science', code: 'BSC' },
  { name: 'Social Studies', code: 'SOS' },
  { name: 'Civic Education', code: 'CIV' },
  { name: 'Computer Studies', code: 'CMP' },
];

const STUDENT_NAMES = [
  'Amina Bello',
  'Chinedu Okafor',
  'Fatima Yusuf',
  'Tobi Adeyemi',
  'Ngozi Eze',
  'Musa Ibrahim',
  'Blessing Ogun',
  'Kelechi Nwankwo',
  'Zainab Sani',
  'Emeka Obi',
  'Halima Abubakar',
  'Segun Balogun',
  'Chiamaka Uche',
  'Yakubu Danjuma',
  'Funke Alade',
  'Ifeanyi Nnaji',
  'Aisha Lawal',
  'David Ekpo',
  'Rukayat Ojo',
  'Samuel Etim',
];

const DEMO_PASSWORDS: Record<string, string> = {
  student: 'Student@123',
  teacher: 'Staff@123',
  school_admin: 'Staff@123',
  bursar: 'Staff@123',
  exam_officer: 'Staff@123',
};

async function ensureCredentials(schoolId: string) {
  await withTenant({ schoolId, role: 'super_admin' }, async (tx) => {
    const rows = await tx.select().from(s.users).where(eq(s.users.schoolId, schoolId));

    for (const user of rows) {
      if (user.role === 'student' && user.regNumber && user.username !== user.regNumber) {
        await tx
          .update(s.users)
          .set({ username: user.regNumber, displayUsername: user.regNumber })
          .where(eq(s.users.id, user.id));
      }

      const [account] = await tx
        .select()
        .from(s.accounts)
        .where(eq(s.accounts.userId, user.id))
        .limit(1);

      if (!account) {
        await tx.insert(s.accounts).values({
          schoolId,
          userId: user.id,
          accountId: user.id,
          providerId: 'credential',
          password: await argon2.hash(DEMO_PASSWORDS[user.role] ?? 'Password@123', {
            type: argon2.argon2id,
          }),
        });
      }
    }
  });
}

async function seed() {
  const existing = await db
    .select({ id: s.schools.id })
    .from(s.schools)
    .where(eq(s.schools.slug, 'greenfield'))
    .limit(1);

  if (existing.length > 0) {
    await ensureCredentials(existing[0].id);
    console.log('Seed already applied, login credentials ensured');
    await pool.end();
    return;
  }

  const schoolId = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.role', 'super_admin', true)`);

    const [school] = await tx
      .insert(s.schools)
      .values({
        name: 'Greenfield Academy',
        slug: 'greenfield',
        address: '12 Palm Road, Ikeja, Lagos',
        phone: '+234 800 000 0000',
        email: 'hello@greenfield.test',
        motto: 'Knowledge and Character',
        plan: 'premium',
      })
      .returning();

    await tx.insert(s.schoolFeatures).values(
      ['cbt', 'fees', 'parent_portal', 'report_cards', 'sms_notifications', 'custom_branding'].map(
        (feature) => ({ schoolId: school.id, feature, enabled: true }),
      ),
    );

    const [session] = await tx
      .insert(s.academicSessions)
      .values({
        schoolId: school.id,
        name: '2026/2027',
        isCurrent: true,
        startDate: '2026-09-01',
        endDate: '2027-07-31',
      })
      .returning();

    const [firstTerm] = await tx
      .insert(s.terms)
      .values([
        {
          schoolId: school.id,
          sessionId: session.id,
          name: 'first',
          isCurrent: true,
          startDate: '2026-09-01',
          endDate: '2026-12-15',
        },
        {
          schoolId: school.id,
          sessionId: session.id,
          name: 'second',
          startDate: '2027-01-08',
          endDate: '2027-04-02',
        },
        {
          schoolId: school.id,
          sessionId: session.id,
          name: 'third',
          startDate: '2027-04-20',
          endDate: '2027-07-31',
        },
      ])
      .returning();

    const [jss1] = await tx
      .insert(s.classLevels)
      .values([
        { schoolId: school.id, name: 'JSS1', orderIndex: 1 },
        { schoolId: school.id, name: 'JSS2', orderIndex: 2 },
      ])
      .returning();

    const [classA, classB] = await tx
      .insert(s.classes)
      .values([
        { schoolId: school.id, classLevelId: jss1.id, name: 'A', capacity: 40 },
        { schoolId: school.id, classLevelId: jss1.id, name: 'B', capacity: 40 },
      ])
      .returning();

    const subjectRows = await tx
      .insert(s.subjects)
      .values(SUBJECTS.map((subject) => ({ schoolId: school.id, ...subject })))
      .returning();

    await tx.insert(s.classSubjects).values(
      [classA, classB].flatMap((klass) =>
        subjectRows.map((subject) => ({
          schoolId: school.id,
          classId: klass.id,
          subjectId: subject.id,
        })),
      ),
    );

    const [waec] = await tx
      .insert(s.gradingScales)
      .values({ schoolId: school.id, name: 'WAEC', isDefault: true })
      .returning();

    const ranges = [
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

    await tx.insert(s.gradingScaleRanges).values(
      ranges.map((range, index) => ({
        schoolId: school.id,
        gradingScaleId: waec.id,
        minScore: range.min,
        maxScore: range.max,
        grade: range.grade,
        remark: range.remark,
        orderIndex: index,
      })),
    );

    const assessmentRows = await tx
      .insert(s.assessmentTypes)
      .values([
        { schoolId: school.id, name: 'CA1', maxScore: 20, orderIndex: 1 },
        { schoolId: school.id, name: 'CA2', maxScore: 20, orderIndex: 2 },
        { schoolId: school.id, name: 'Exam', maxScore: 60, orderIndex: 3, isExam: true },
      ])
      .returning();

    const staffUsers = await tx
      .insert(s.users)
      .values([
        {
          schoolId: school.id,
          name: 'Ibrahim Sule',
          email: 'principal@greenfield.test',
          role: 'school_admin',
        },
        {
          schoolId: school.id,
          name: 'Ada Nwosu',
          email: 'ada@greenfield.test',
          role: 'teacher',
        },
        {
          schoolId: school.id,
          name: 'Tunde Adebayo',
          email: 'tunde@greenfield.test',
          role: 'teacher',
        },
        {
          schoolId: school.id,
          name: 'Grace Eze',
          email: 'grace@greenfield.test',
          role: 'teacher',
        },
      ])
      .returning();

    await tx.insert(s.staff).values(
      staffUsers.map((user, index) => ({
        schoolId: school.id,
        userId: user.id,
        employeeNumber: `EMP-${String(index + 1).padStart(3, '0')}`,
        designation: index === 0 ? 'Principal' : 'Teacher',
        dateHired: '2024-09-01',
      })),
    );

    const studentUsers = await tx
      .insert(s.users)
      .values(
        STUDENT_NAMES.map((name, index) => ({
          schoolId: school.id,
          name,
          regNumber: `GRE/2026/${String(index + 1).padStart(4, '0')}`,
          role: 'student' as const,
          mustChangePassword: true,
        })),
      )
      .returning();

    const studentRows = await tx
      .insert(s.students)
      .values(
        studentUsers.map((user, index) => ({
          schoolId: school.id,
          userId: user.id,
          classId: index < 10 ? classA.id : classB.id,
          gender: index % 2 === 0 ? ('female' as const) : ('male' as const),
          dateOfBirth: `201${2 + (index % 4)}-0${(index % 9) + 1}-1${index % 9}`,
          admissionDate: '2026-09-01',
        })),
      )
      .returning();

    const guardianRows = await tx
      .insert(s.guardians)
      .values(
        Array.from({ length: 5 }, (_, index) => ({
          schoolId: school.id,
          firstName: 'Guardian',
          lastName: `Family ${index + 1}`,
          phone: `+23480000000${index}`,
          relationship: 'Parent',
        })),
      )
      .returning();

    await tx.insert(s.studentGuardians).values(
      guardianRows.map((guardian, index) => ({
        schoolId: school.id,
        studentId: studentRows[index].id,
        guardianId: guardian.id,
        isPrimary: true,
      })),
    );

    await tx.insert(s.teacherAssignments).values([
      {
        schoolId: school.id,
        teacherId: staffUsers[1].id,
        subjectId: subjectRows[0].id,
        classId: classA.id,
        termId: firstTerm.id,
      },
      {
        schoolId: school.id,
        teacherId: staffUsers[1].id,
        subjectId: subjectRows[0].id,
        classId: classB.id,
        termId: firstTerm.id,
      },
      {
        schoolId: school.id,
        teacherId: staffUsers[2].id,
        subjectId: subjectRows[1].id,
        classId: classA.id,
        termId: firstTerm.id,
      },
      {
        schoolId: school.id,
        teacherId: staffUsers[3].id,
        subjectId: subjectRows[2].id,
        classId: classB.id,
        termId: firstTerm.id,
      },
    ]);

    await tx.insert(s.scores).values(
      studentRows.slice(0, 10).flatMap((student, studentIndex) =>
        assessmentRows.map((assessment, assessmentIndex) => ({
          schoolId: school.id,
          studentId: student.id,
          subjectId: subjectRows[0].id,
          classId: classA.id,
          termId: firstTerm.id,
          assessmentTypeId: assessment.id,
          score: String((studentIndex * 3 + assessmentIndex * 5) % (assessment.maxScore + 1)),
          enteredBy: staffUsers[1].id,
        })),
      ),
    );

    console.log(
      `Seeded ${school.name}: 2 classes, ${subjectRows.length} subjects, ${studentRows.length} students, 4 staff`,
    );

    return school.id;
  });

  await ensureCredentials(schoolId);
  await pool.end();
}

seed().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

import { pgEnum } from 'drizzle-orm/pg-core';

export const userRole = pgEnum('user_role', [
  'super_admin',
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
]);

export const userStatus = pgEnum('user_status', [
  'active',
  'suspended',
  'graduated',
  'withdrawn',
]);

export const gender = pgEnum('gender', ['male', 'female', 'other']);

export const termName = pgEnum('term_name', ['first', 'second', 'third']);

export const attendanceStatus = pgEnum('attendance_status', [
  'present',
  'absent',
  'late',
  'excused',
]);

export const resultStatus = pgEnum('result_status', [
  'draft',
  'submitted',
  'reviewed',
  'published',
]);

export const invoiceStatus = pgEnum('invoice_status', [
  'unpaid',
  'partial',
  'paid',
  'cancelled',
]);

export const paymentStatus = pgEnum('payment_status', [
  'pending',
  'success',
  'failed',
  'abandoned',
]);

export const questionType = pgEnum('question_type', [
  'mcq_single',
  'mcq_multi',
  'true_false',
  'short_answer',
]);

export const examStatus = pgEnum('exam_status', ['draft', 'scheduled', 'live', 'closed']);

export const examKind = pgEnum('exam_kind', ['test', 'exam']);

export const attemptStatus = pgEnum('attempt_status', [
  'in_progress',
  'submitted',
  'expired',
  'graded',
]);

export const announcementAudience = pgEnum('announcement_audience', [
  'all',
  'class',
  'staff',
  'parents',
  'students',
]);

export const discountType = pgEnum('discount_type', ['percent', 'fixed']);

export const providerMode = pgEnum('provider_mode', ['test', 'live']);

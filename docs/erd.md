# Entity Relationship Overview

Schema source: `server/src/db/schema`. Migrations: `server/db/migrations`.
Every table except `schools` has `school_id` and RLS.

## Tenancy and academics

- `schools` 1-n everything (`school_id`). `school_features` holds per-school flags.
- `schools` 1-n `academic_sessions` 1-n `terms`.
- `schools` 1-n `class_levels` 1-n `classes`.
- `subjects` n-n `classes` through `class_subjects`.
- `teacher_assignments` links a teacher (`users`), `subjects`, `classes`, `terms`.

## People

- `users` is the identity table (login, role, reg number). Staff, students and parents
  all have a `users` row.
- `students` 1-1 `users`, n-1 `classes`.
- `staff` 1-1 `users`.
- `guardians` n-n `students` through `student_guardians`.

## Attendance and assessment

- `attendance_records` links `students`, `classes`, `users` (marked_by), one row per
  student, date and period.
- `assessment_types` define the score components (max scores must total 100).
- `scores` links `students`, `subjects`, `classes`, `terms`, `assessment_types`;
  `source` records a manual entry or a CBT exam.
- `grading_scales` 1-n `grading_scale_ranges`.
- `results` is one row per student and term (totals, position, remarks, status,
  `incomplete`, and a per-subject breakdown with component detail).

## Fees

- `fee_structures` n-1 `terms`; `fee_items` n-1 `fee_structures`.
- `invoices` n-1 `students`, `terms`; `invoice_items` n-1 `invoices`.
- `payments` n-1 `invoices`; `receipts` n-1 `payments`.
- `payment_provider_configs` per school and provider; `webhook_events` for idempotency.
- `discounts` link `students` and `terms`.

## CBT

- `question_banks` n-1 `subjects`; `questions` n-1 `question_banks`; `options` n-1
  `questions`.
- `exams` n-1 `subjects`, `terms`; `exam_classes` links `exams` and `classes`.
- `exam_attempts` links `exams` and `students`; `attempt_answers` links an attempt and a
  question (autosaved).

## System

- `announcements`, `notifications`, `audit_logs`, `timetable_slots`.

## Auth tables

`users`, `sessions`, `accounts`, `verifications` follow the Better Auth shape, with
`school_id` and school-specific fields added.

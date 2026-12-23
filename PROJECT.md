# SchoolOS (School Management System MVP)

> Read this file first. It describes the whole project and where work stopped.

## 1. Overview
A school management system for running a school from one app: students, staff, attendance,
continuous assessment, exams (including computer based tests), results and report cards,
and fee payments. Two deployment modes share one codebase: SaaS (multi-tenant) and
single-tenant. Primary market: Nigeria (Naira, three-term year, WAEC style grading).
Working name is SchoolOS and must be a single config constant so it can be rebranded.

## 2. Current Status
- Stage: Testing
- Last updated: 2026-12-18
- Last completed step: School-wide fee structures and clearer invoice generation feedback
- Currently working on: nothing
- Production URL: https://school-os-steel-one.vercel.app

## 3. Next Steps
The roadmap from the gap analysis is complete. SSO is wired but needs provider
credentials to activate and be tested. Remaining ideas are under Known Issues.

## 4. Tech Stack
| Part | Choice | Notes |
|------|--------|-------|
| Frontend | React + TypeScript + Vite | React Router, TanStack Query, RHF + Zod, Tailwind, Lucide, Recharts |
| Database | Neon (serverless Postgres) | Drizzle ORM, versioned SQL migrations |
| Backend API | TypeScript API in /server | Hono on Node |
| Auth | Better Auth | Self-managed in the API, argon2id hashes, reg-number credential flow |
| Tenant isolation | Postgres RLS | Per-request session variables |
| File storage | Cloudflare R2 or S3 compatible | Behind a StorageProvider interface |
| Payments | Pluggable providers | Paystack first, Monnify and Flutterwave stubs |
| Testing | Vitest + Playwright | |

## 5. Folder Structure
```
SMS/
  .opencode/                  (installed skills)
  design-system/schoolos/     (MASTER.md design tokens, page overrides)
  docs/                       (design-system, permissions, roles, erd, deployment,
                               saas-vs-single, competitor-gap-analysis, remaining-gaps)
  server/                     (Hono API, npm workspace)
    db/migrations/            (SQL migrations: schema, RLS, app role)
    drizzle.config.ts         (Drizzle Kit config)
    src/index.ts              (server entry)
    src/app.ts                (Hono app factory, routes, error handling)
    src/auth.ts               (Better Auth instance)
    src/modules/setup.ts      (setup wizard logic and schema, tested)
    src/env.ts                (Zod validated env)
    src/config.ts             (app name, deployment mode helpers)
    src/request-context.ts    (AsyncLocalStorage request context)
    src/types.ts              (Hono app env types)
    src/middleware/           (school resolution, session loading, tenant db, roles)
    src/routes/               (config, auth, account, users, academics, students, staff,
                               attendance, setup, me)
    src/lib/tenant.ts         (RLS transaction wrapper)
    src/lib/billing.ts        (term invoice creation shared by fees and enrollment)
    src/payments/             (provider types, registry, Paystack, Monnify and
                               Flutterwave stubs, shared apply logic)
    src/db/client.ts          (Drizzle client, pg pool)
    src/db/seed.ts            (demo school seed)
    src/db/rls.test.ts        (tenant isolation tests)
    src/db/schema/            (99 tables in domain files)
  src/                        (React web app)
    app/guards.tsx            (auth and role guards)
    app/layouts/              (staff, portal, exam shells)
    app/providers.tsx         (React Query provider)
    app/router.tsx            (routes)
    components/ui/            (button, input, card, table)
    components/placeholder-page.tsx
    features/auth/            (login page)
    features/dashboard/       (school, teacher and bursar dashboards)
    features/portal/          (student and parent home, child switcher, attendance,
                               results, fees, assignments)
    features/cbt/             (question bank authoring, exam room)
    features/setup/           (setup wizard, status hook)
    features/academics/       (sessions, terms, classes, subjects)
    features/students/        (student CRUD, search, filters, import, slips, profile
                               statement with tabs)
    features/assignments/     (assignment authoring, submissions, grading)
    features/admissions/      (applicant funnel, status, enrollment)
    features/communications/  (compose, templates, message log)
    features/operations/       (library, transport, hostel, inventory)
    features/staff/           (staff CRUD, search, filters, pagination, profile)
    features/attendance/      (class register, status marking, export)
    features/assessments/     (score entry grid, lock)
    features/results/         (compute, publish, printable report card)
    features/fees/            (invoices, manual payments, fee structure)
    features/announcements/   (compose and list announcements)
    features/settings/        (school profile and policies)
    features/platform/        (tenants, plans, feature flags)
    lib/api.ts                (fetch wrapper, ApiError)
    lib/session.ts            (session and config hooks, role helpers)
    lib/cn.ts                 (class name helper)
    main.tsx                  (entry)
    index.css                 (design tokens, Tailwind theme)
  index.html
  public/brand/              (logo, favicon, social, product and print assets)
  public/favicon.ico
  vite.config.ts              (React, Tailwind, /api proxy)
  api/index.ts                (Hono app exposed as a Vercel Node function)
  vercel.json                 (Vercel build, rewrites and function config)
  tsconfig.json               (strict, web)
  tsconfig.node.json          (vite config types)
  eslint.config.js
  package.json                (npm scripts, workspaces)
  .env.example                (variable names only)
  PROJECT.md
  README.md                   (setup, scripts, demo logins)
```
Planned (from the brief): /src (features, components, hooks, types), /server (db,
modules, payments, jobs, lib), /docs (permissions.md, erd.md, deployment.md,
saas-vs-single.md).

## 6. Features
| Feature | Status | Where it lives |
|---------|--------|----------------|
| Setup wizard | In progress | /src/features/setup, /server/src/modules/setup.ts |
| Sessions, terms, classes, subjects | In progress | /src/features/academics, /server/src/routes/academics.ts |
| Students and staff | In progress | /src/features/students, /src/features/staff |
| Attendance | In progress | /src/features/attendance, /server/src/routes/attendance.ts |
| Assessments and scores | In progress | /src/features/assessments, /server/src/routes/assessments.ts |
| Results and report cards | In progress | /src/features/results, /server/src/routes/results.ts |
| Fees and payments | In progress | /src/features/fees, /server/src/routes/fees.ts, /server/src/payments |
| CBT exam room | In progress | /src/features/cbt, /server/src/routes/cbt.ts |
| Dashboards | In progress | /src/features/dashboard, /src/features/portal |
| Announcements and settings | Not started | /src/features/settings |
| SaaS operator tools | Not started | /src/features/saas-admin |

## 7. Database
Neon project: `SchoolOS`, id `quiet-night-90085914`, region `aws-eu-west-2` (London),
Postgres 18. Connection strings live in `.env` (never committed).

99 tables in `server/src/db/schema`, migrated to Neon. Domains: schools and features,
sessions and terms, class levels, classes, subjects, users, sessions, accounts,
verifications, students, guardians, staff, teacher assignments, attendance,
assessment types, grading scales and ranges, scores, results, fee structures and
items, invoices, payments, provider configs, webhook events, receipts, discounts,
question banks, questions, options, exams, exam classes, attempts, answers,
announcements, notifications, audit logs, timetable slots.

Every table carries `school_id` (except `schools` itself) and has Row Level Security
enabled and forced. Policies read `app.current_school_id()` and `app.current_role()`.
The API connects as `schoolos_app` (no RLS bypass). Migrations run as the owner role.
`scores.source` records whether a score is `manual` or came from a CBT exam,
`results.incomplete` flags a result with missing assessment components, and
`score_locks` holds a class/subject/term lock independent of the score rows.
Migrations: `server/db/migrations/0000_*` (schema), `0001_rls.sql` (policies),
`0002_app_role.sql` (app role grants).

Seed: Greenfield Academy, 1 session and 3 terms, 2 class levels, 2 classes, 6 subjects,
WAEC grading, 3 assessment types, 4 staff, 20 students, 5 guardians, sample scores.

## 8. API / Routes
- `GET /api/health`: returns `{ ok: true, mode }` for the current deployment mode.
- `GET /api/config`: deployment mode, app name, current school branding and the school's
  feature flags (the web menu hides disabled modules).
- `GET /api/setup/status`: whether first-run setup is needed, and the mode.
- `POST /api/setup`: creates the school, session and terms, classes, subjects, grading
  scale, assessment types and admin account in one transaction (single mode only).
- `/api/academics/*`: sessions, terms, class levels, classes and subjects. Reads for any
  staff session, writes for `school_admin`, all tenant-scoped through RLS. Subjects can
  be imported from CSV (`/subjects/import`, template at `/subjects/import/template`), and
  a class's subjects are read and replaced with `/class-subjects`.
  Also `GET /promotion/preview` (active students with a suggested promote, repeat or
  graduate outcome and target class) and `POST /promotion` (apply in one transaction,
  optionally set the next current term and create its invoices). Timetable:
  `GET/POST /timetable` and `DELETE /timetable/:id`, with class and teacher overlap
  checks.
- `/api/assignments/*`: staff create, list and delete assignments, read the class roster
  with submissions, and grade a submission. The portal lists a child's assignments and a
  student can submit or update their answer until it is graded.
- `/api/students/*`: list with search, class and status filters plus pagination; enroll
  (one transaction: user, student, account, guardian links and this term's invoice from
  the class fee structure) with auto reg number and temp password; update, soft delete;
  `GET /:id/statement` returns one student's profile, guardians, term, fees and payments,
  attendance, assigned CBT exams with attempts, score sheet and result (staff, the
  student or a linked parent). `POST /:id/guardians/:guardianId/account` creates or links
  a parent login for a guardian and returns a one-time temporary password. Documents:
  `POST /:id/documents` and `DELETE /documents/:id` (a photo document also sets the
  student photo). Writes for `school_admin` or `registrar`. `GET /import/template`
  returns a CSV template and `POST /import` validates rows and returns row-level errors
  or the one-time credentials.
- `/api/applications/*`: applicant list with status and search filters, create (auto
  application number), status/notes update, and `POST /:id/enroll` which reuses the
  enrollment transaction and marks the application accepted.
- `/api/staff/*`: list with search and role filters plus pagination; create (temp
  password), update, soft delete. Writes for `school_admin`.
- `/api/attendance/*`: class roster for a date, bulk save (upsert per student), class
  summary, today's school rate, CSV export, school absentee list, per-student summary
  and the logged-in student's own attendance.
- `/api/assessments/*`: assessment type config (max 100 total), score grid for a
  class/subject/term, bulk score save with max and lock validation, lock and unlock.
  Scores entered by a CBT exam are marked as source `cbt` and the grid shows them
  read-only.
- `/api/analytics/overview`: enrollment by class level, term attendance rate, fee
  collection, average result and CBT counts for leadership.
- `/api/results/*`: compute results for a class and term (grades, subject and overall
  positions, per-subject component detail with CBT/paper totals and an incomplete flag,
  optional `skipIncomplete`), list results, edit remarks, publish (skips incomplete
  results unless `includeIncomplete`), the logged-in student's published results, the
  full printable report card with attendance summary, and a CSV export of a class's
  results with per-subject score and grade.
- `/api/fees/*`: fee structures with items, invoice generation per class and term,
  paginated invoice list, invoice detail with payments and receipts, manual payment
  recording (updates balance and creates a receipt), a collection summary, checkout
  initialization, provider settings, and the student's own fees. Reports:
  `GET /reports/summary` (overall, by status, by class), `GET /reports/debtors` (students
  with a balance) and `GET /reports/debtors/:studentId/statement` (printable statement
  with invoice items, payments and receipts). Discounts (`/discounts`) are applied when
  an invoice is created, expenses (`/expenses`) feed the report's expense and net totals,
  and the Fees page exports the collection and debtor tables as CSV in the browser.
- `POST /webhooks/payments/:provider`: verifies the provider signature, stores the event
  idempotently, and applies the payment result through one shared function.
- `/api/cbt/*`: question banks and questions, exams (create, list, status, questions),
  analytics, the student's available exams, starting and resuming attempts, fetching an
  attempt with saved answers, answer autosave, and submit with auto marking and score
  posting to the linked assessment component. Exam creation takes class levels and
  assigns every arm of each level. Question and option order honors the
  exam's shuffle flags, deterministically per attempt so a refresh keeps the same order.
  `GET /questions/import/template` and `POST /exams/:id/questions/import` bulk-import a
  CSV of questions into an exam (filed under an automatic per-subject bank).
  `POST /banks/:id/questions/import` does the same into a chosen library bank.
  `POST /exams/:id/questions` adds one question (with options) to an exam.
- `/api/dashboard/summary`: enrollment, today's attendance rate, fee totals for the
  current term, live exams and recent activity. `/api/dashboard/teacher`: my
  assignments with score-entry progress and today's attendance per class.
  `/api/dashboard/bursar`: term fee totals, status split, top debtors and recent
  payments. `/api/dashboard/support`: behaviour, clinic, counselling and plan counts
  with recent records.
- `/api/communications/*`: message templates (list, create, delete), a send endpoint
  (in-app, SMS or email to a class, a role or everyone, with per-recipient logging) and
  the message log. SMS uses Termii and email uses SendGrid when their keys are set;
  otherwise messages are logged as queued.
- `/api/operations/*`: library books and loans (availability check, return), transport
  routes, stops and student assignments, hostels, rooms and bed allocations (capacity
  check), and inventory items with stock movements.
- `/api/support/*`: behaviour records, health visits, counselling sessions and support
  plans for a student (list, create, delete; plans can be closed or reopened). Writes are
  limited by role (teachers/counsellors for behaviour, nurses for health, counsellors and
  the dean for counselling and plans).
- `/api/announcements/*`: staff list and compose, audience feed for students and parents,
  delete. Creating one notifies every user in the school.
- `/api/notifications/*`: my notifications with unread count, mark one read, mark all read.
- `/api/settings`: school profile, branding and policy settings, editable by `school_admin`.
- `/api/platform/*`: super admin tenant list with student counts and features, platform stats,
  school creation (school plus admin with temp password), plan and status updates, and
  per-school feature toggles.
- `/api/auth/*`: Better Auth handler (sign up, sign in, session, sign out).
- `POST /api/account/login`: identifier (reg number, email or phone) plus password.
  Handles lockout and audit logging.
- `POST /api/account/change-password`: current plus new password for the session.
- `POST /api/users/:id/reset-password`: admin or teacher resets a student password, and
  a school admin can reset a parent password; returns a one-time temporary password.
- `GET /api/me`: current user plus a tenant-scoped student count (proves RLS).
- `GET /api/me/children`: the students a portal account can see (the student
  themselves, or a parent's linked children). The portal `me` endpoints (`attendance`,
  `results`, `fees`) accept `?studentId=` and authorize it against that list. Students and
  parents are limited to the portal allowlist; other tenant routes return 403 for them.

## 9. Environment Variables
Names only, values live in `.env` (gitignored):
- `DEPLOYMENT_MODE`: `saas` or `single`
- `PORT`: API port (3001)
- `DATABASE_URL`: pooled Neon connection as the `schoolos_app` role (RLS enforced)
- `DIRECT_DATABASE_URL`: direct Neon connection as the owner role (migrations only)
- `NODE_ENV`: development, test or production
- `BETTER_AUTH_SECRET`: signs sessions and cookies
- `APP_URL`: API origin (http://localhost:3001)
- `WEB_URL`: web origin (http://localhost:5173)
- `PAYSTACK_SECRET_KEY`: server-side Paystack key (optional until online payments are on)
- `TERMII_API_KEY`, `TERMII_SENDER_ID`: SMS delivery (optional; messages are queued without them)
- `SENDGRID_API_KEY`, `MAIL_FROM`: email delivery (optional; messages are queued without them)
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`: Google SSO (optional)
- `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `MICROSOFT_TENANT_ID`: Microsoft SSO
  (optional; tenant defaults to `common`)

## 10. How to Run
```
npm install          # install all dependencies
npm run dev          # web on http://localhost:5173 and API on http://localhost:3001
npm run dev:web      # web only
npm run dev:server   # API only
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build
npm --workspace server run build   # compiled API for the Vercel function
npm --workspace server run db:generate   # create a migration from schema changes
npm --workspace server run db:migrate    # apply migrations (owner role)
npm --workspace server run db:seed       # seed the demo school
npm --workspace server run db:studio     # Drizzle Studio
```
Health check: `GET http://localhost:3001/api/health`.

## 11. Decisions
- 2026-12-16: Hosted on Vercel as one project, `school-os` on the
  `phrankleentms-projects` team. The Vite app is static and the Hono API runs as a Node
  function (`api/index.ts`). Production URL is https://school-os-steel-one.vercel.app.
- 2026-12-15: Paystack is left as is until launch, when a Paystack account and keys are
  set up. The adapter and webhook code stay in place, untested live.
- 2026-12-15: Student login uses the Better Auth username plugin with the registration
  number as username. Staff log in with email.
- 2026-12-15: Login endpoint enforces lockout after 5 failed attempts for 15 minutes and
  writes audit log entries.
- 2026-12-15: Better Auth runs on the owner (DIRECT_DATABASE_URL) connection because
  identity must be resolved before a tenant context exists. All domain data access uses
  schoolos_app with RLS.
- 2026-12-15: Better Auth generates uuid ids (advanced.database.generateId) to match the
  uuid schema. Passwords use argon2id.
- 2026-12-15: RLS is enforced with FORCE ROW LEVEL SECURITY, and the API connects as a
  dedicated `schoolos_app` role with no RLS bypass. The owner role is used only for
  migrations, because the Neon owner role bypasses RLS.
- 2026-12-15: All ids are uuid. Better Auth tables are named users, sessions, accounts
  and verifications, with extra school_id and domain columns.
- 2026-12-15: Money is stored as bigint in kobo. Scores and totals use numeric.
- 2026-12-14: Neon project SchoolOS created in aws-eu-west-2 (London), closest region to Nigeria.
- 2026-12-14: API framework is Hono, auth is Better Auth (owner confirmed).
- 2026-12-14: Both deployment modes (saas and single) are in scope. A written draft of
  how to move between them is pending owner approval.
- 2026-12-14: Database is Neon Postgres. The "supabase client" mention in the brief's
  folder example is ignored.
- 2026-12-14: Package manager is npm. A git repo will be initialized in the project root.
- 2026-12-14: Design system generated with ui-ux-pro-max and saved to
  docs/design-system.md and design-system/schoolos/MASTER.md.

## 12. Open Questions
1. Approve the folder structure and Phase 1 build order proposed in chat.

## 13. Known Issues
- Paystack checkout is coded but not tested with live keys.
- Feature flags are stored per school and enforced across the app; a missing row means
  the feature is on.
- SSO for Google and Microsoft is wired through Better Auth, but it is inactive until
  the provider credentials are set and has not been tested against a live provider.
- SMS and email providers are implemented but need `TERMII_API_KEY` /
  `SENDGRID_API_KEY` plus `MAIL_FROM`; without keys messages are logged as queued.
- Push notifications are not implemented; in-app notifications are the only push-like channel.
- The CBT offline cache uses localStorage, so it is bounded by browser storage limits.
- Short-answer CBT questions are not auto-marked; only objective questions are scored on
  submit.
- The student profile lives in the staff app; the student and parent portal still uses
  separate pages rather than the shared statement view.
- Assignment submissions are text only; file uploads need the storage provider.
- CBT scores are hidden from students until a staff member releases the exam results.
- Discounts can be reapplied to unpaid invoices from the student profile; paid or
  cancelled invoices are skipped.- The result approval flow is simplified (compute, then publish); there is no separate
  review state or per-result approval yet.
- Attendance can't be marked for a future date and respects the school's edit window,
  but there is no per-role exemption from the window.
- Student photo upload is not built yet.
- Printed slips show the registration number only; passwords are shown once at creation.
- A temporary password sends the user to the Change password page, but they can still
  navigate away; there is no server-side block until the password is changed.
- The demo seed has no classes under JSS2, so promotion suggestions have no target
  class until an admin creates them.
- CBT management (exam list, analytics, status/result release, adding questions) is
  still school-wide for teachers. This is intentional for now so a teacher covering
  another class's exam can use it; a per-exam invigilator grant is the planned
  least-privilege alternative. CBT creation and student access are class-scoped.
- A teacher with no class assignment sees no students (by design).
- Principal, vice principal and dean share a leadership dashboard; the librarian still
  sees the school dashboard.
- The demo role accounts come from `db:seed-roles`, not `db:seed`; run it once to
  create a login for each staff role.
- Student documents store a URL; uploading files needs the storage provider.
- Applications are reviewed by staff; the public form creates them with source
  `online` but there is no email confirmation to the applicant yet.
- Operations in the portal show a child's transport, hostel bed and library loans;
  cafeteria and room booking are not built.
- Support records are staff-only; there is no student or parent view of behaviour,
  health, counselling or support plans.
- Setup runs in single mode only; SaaS tenant creation comes with operator tools.
- The setup wizard does not collect fee items yet (fees module comes later).
- Super admin login has no school context yet; needs a design.
- Phone number login works only when the phone is stored on the user.
- Better Auth session rows have a null school_id; auth reads run on the owner connection.
- Playwright covers the smoke flows, accessibility checks and a few core staff/portal
  flows; exam-room offline and payment flows are not automated.
- Startup guardrails for mode switching are documented but not implemented.

## 14. Change Log
### 2026-12-22 School groups and a group dashboard
- What changed: Added `school_groups` and `schools.group_id` (migration 0041) with a
  School groups section on the Platform page for super admins: create and remove
  groups, add or remove schools, and open a combined dashboard showing each school's
  students, staff, billed, paid and outstanding fees plus today's attendance rate, with
  group totals. `school_groups` is restricted by RLS to the platform role.
- Verified live: with a temporary super_admin role, a group was created, Greenfield
  Academy assigned, the dashboard returned 25 students, 14 staff and ₦2.45m billed, then
  the school was removed and the group deleted. Typecheck, lint and all 21 e2e tests
  pass.
- Files touched: server/src/db/schema/school.ts,
  server/db/migrations/0041_milky_mad_thinker.sql, server/src/routes/platform.ts,
  src/features/platform/platform-page.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-22 LMS quizzes
- What changed: Added `course_quizzes`, `quiz_questions` and `quiz_attempts` (migration
  0040, RLS). Staff build multiple-choice quizzes in a new Quizzes tab in Academics
  (title, description, up to 30 questions with 2-6 options and a correct answer), then
  publish or unpublish. Students and parents see published quizzes for the child's
  class in the portal, answer them and submit once; the result is auto-marked and a
  review shows the correct answers and the chosen one. Correct answers are not sent
  before submission.
- Verified live: a two-question quiz for JSS1 A was created and published; the student
  saw it, opened it (no correct answers exposed), submitted 2/2, reviewed it, and a
  second submit was rejected with 409. Then it was deleted. Typecheck, lint and all 21
  e2e tests pass.
- Files touched: server/src/db/schema/academics.ts,
  server/db/migrations/0040_material_onslaught.sql, server/src/routes/quizzes.ts,
  server/src/app.ts, server/src/middleware/tenant.ts,
  src/features/academics/academics-page.tsx, src/features/portal/quizzes-page.tsx,
  src/app/router.tsx, src/app/layouts/portal-shell.tsx,
  src/features/portal/portal-home.tsx, src/lib/i18n.tsx, e2e/pages.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-22 Fix a blank Assessments screen when a CA matched the class
- What changed: The Assessments page computed its CA list before `effectiveTermId`
  was declared. The filter short-circuited for most classes, but once a class had a CA
  component the comparison read the variable in its temporal dead zone and threw. The
  CA list is now computed after the term is resolved. The new error boundary turned
  the blank screen into an error page while this was diagnosed.
- Verified: reproduced with SS2 A on the Assignments, Assessments, Results and
  Students pages as the principal and as a teacher; after the fix all four load with
  no page error. Typecheck, lint and the build pass.
- Files touched: src/features/assessments/assessments-page.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-22 Blank-screen recovery: error boundary and lazy retry
- What changed: Every lazy page import now goes through `lazyWithRetry`, which retries
  once by reloading when a chunk fails to load (typical after a deploy or a dropped
  connection), and the router is wrapped in an `ErrorBoundary` that shows a reload
  message with the error instead of a blank white page. The production build also
  listens for Vite's `vite:preloadError` and reloads.
- Verified: reproduced the assignments class selection without errors, then confirmed
  that routing still works: typecheck, lint, build and all 21 e2e tests pass.
- Files touched: src/lib/lazy-with-retry.ts, src/components/error-boundary.tsx,
  src/app/router.tsx, src/main.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-22 Class discussions and a database pool guard
- What changed: Added `course_discussions` and `discussion_replies` (migration 0039,
  RLS) with a Discussions tab in Academics and a Discussions page in the portal. Staff
  start discussions for a class, subject and term; staff and families reply; the author
  or an admin can delete. Also added error handlers to the main and auth Postgres pools,
  so a recycled idle Neon connection can no longer crash the API (the API died mid-e2e
  with an unhandled ECONNRESET before this).
- Verified live: a staff discussion was created, the student saw it, opened it, replied,
  and the staff view showed the reply; then it was deleted. Typecheck, lint, build and
  the e2e suite pass (one login flake passed on rerun).
- Files touched: server/src/db/schema/academics.ts,
  server/db/migrations/0039_good_shatterstar.sql, server/src/routes/discussions.ts,
  server/src/app.ts, server/src/middleware/tenant.ts, server/src/db/client.ts,
  server/src/auth.ts, src/features/academics/academics-page.tsx,
  src/features/portal/discussions-page.tsx, src/app/router.tsx,
  src/app/layouts/portal-shell.tsx, src/features/portal/portal-home.tsx,
  src/lib/i18n.tsx, e2e/pages.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-22 Staff appraisals
- What changed: Added `staff_appraisals` (migration 0038, RLS) with HR API list/create/
  update/delete and an Appraisals page under People for admins. Each review records the
  staff member, period, 1-5 rating, strengths, improvements and goals; staff can see
  their own reviews, admins see and manage every review.
- Verified live: an appraisal for Ada was created (rating 4), listed, and deleted.
  Typecheck, lint and all 21 e2e tests pass.
- Files touched: server/src/db/schema/hr.ts,
  server/db/migrations/0038_steep_hawkeye.sql, server/src/routes/hr.ts,
  src/features/staff/appraisals-page.tsx, src/app/router.tsx,
  src/app/layouts/staff-shell.tsx, e2e/pages.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-22 Sidebar navigation with a collapsible rail
- What changed: Replaced the horizontal navigation in both the staff app and the
  portal with a left sidebar. On desktop the sidebar collapses to an icon rail with a
  PanelLeftClose/PanelLeftOpen toggle (remembered in localStorage); on mobile it is an
  off-canvas drawer opened with PanelLeft and closed by the overlay or X. Menu groups
  are sidebar sections, account actions (language, change password, sign out) sit at
  the bottom, and the staff sidebar shows the signed-in user's roles.
- Verified: typecheck, lint and all 21 e2e tests pass (nav tests updated to links);
  checked screenshots of the expanded and collapsed staff sidebar and the student
  portal at 1280px.
- Files touched: src/app/layouts/staff-shell.tsx, src/app/layouts/portal-shell.tsx,
  e2e/flows.spec.ts, e2e/roles.spec.ts, e2e/smoke.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-22 Staff contracts and payroll
- What changed: Added `staff_contracts` and `staff_payroll` (migration 0037, RLS) with a
  Payroll page under People for admins: manage contracts (staff, title, dates, monthly
  salary, end, delete), generate monthly slips from active contracts for a period, edit
  deductions, mark paid or reopen, delete, and see gross/deduction/net totals.
- Verified live: a contract was created for Ada, December slips were generated, a
  deduction was applied (net recalculated) and the slip marked paid; the slip and
  contract were removed. Typecheck, lint and all 21 e2e tests pass.
- Files touched: server/src/db/schema/hr.ts,
  server/db/migrations/0037_nebulous_calypso.sql, server/src/routes/hr.ts,
  src/features/staff/payroll-page.tsx, src/app/router.tsx,
  src/app/layouts/staff-shell.tsx, e2e/pages.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-22 Learning materials
- What changed: Added `course_materials` (migration 0036, RLS) with a Materials tab in
  Academics (class, subject and term filters; notes, links or videos; published or
  hidden; delete) and a Materials page in the portal where students and parents read
  the published items for the child's class. Teachers are limited to their own classes.
- Verified live: a visible material and one for another class were created; the student
  saw only the one for their class; both were deleted. Typecheck, lint and all 21 e2e
  tests pass.
- Files touched: server/src/db/schema/academics.ts,
  server/db/migrations/0036_ancient_nicolaos.sql, server/src/routes/materials.ts,
  server/src/app.ts, server/src/middleware/tenant.ts,
  src/features/academics/academics-page.tsx, src/features/portal/materials-page.tsx,
  src/app/router.tsx, src/app/layouts/portal-shell.tsx,
  src/features/portal/portal-home.tsx, src/lib/i18n.tsx, e2e/pages.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-22 Bank reconciliation
- What changed: Added `bank_accounts` and `bank_statement_lines` (migration 0035, RLS)
  with a Bank reconciliation page under Finance. A bank account links to a ledger
  account; statement lines (date, description, signed amount, reference) can be matched
  to that account's journal entries and marked reconciled. The page shows the ledger
  balance, statement balance, reconciled total and the difference.
- Verified live: a bank account and journal entry were created, a ₦1,000 deposit line was
  added (ledger and statement both ₦1,000, difference 0), matched to its entry and
  reconciled (reconciled total ₦1,000). All test rows were removed. Typecheck, lint and
  all 21 e2e tests pass.
- Files touched: server/src/db/schema/ledger.ts,
  server/db/migrations/0035_easy_reavers.sql, server/src/routes/ledger.ts,
  src/features/fees/bank-page.tsx, src/app/router.tsx,
  src/app/layouts/staff-shell.tsx, e2e/pages.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-22 Ledger budgets
- What changed: Added `ledger_budgets` (migration 0034, RLS) keyed by account and a
  free-form period label, with API list/upsert/delete and a Budgets card on the Ledger
  Reports tab. Each budget shows the budget, the actual from the selected date range and
  the remaining amount (red when overspent).
- Verified live: a budget was saved, updated by upsert, listed and deleted, and the test
  account was removed. Typecheck, lint and all 21 e2e tests pass.
- Files touched: server/src/db/schema/ledger.ts,
  server/db/migrations/0034_vengeful_vargas.sql, server/src/routes/ledger.ts,
  src/features/fees/ledger-page.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-22 Staff leave requests
- What changed: Added `staff_leave` (migration 0033, RLS) with an HR API
  (`GET/POST /api/hr/leave`, `PATCH /api/hr/leave/:id`, `DELETE /api/hr/leave/:id`) and a
  Staff leave page under People. Staff apply for annual, sick, maternity, paternity,
  emergency or other leave; principals, vice principals, school admins and super admins
  see every request and approve or reject it; staff can cancel their own pending
  request.
- Verified live: Ada applied for two days of sick leave (pending), the principal saw it
  and approved it with a note, Ada saw it as approved, and the test row was deleted.
  Typecheck, lint and all 21 e2e tests pass.
- Files touched: server/src/db/schema/hr.ts, server/src/db/schema/index.ts,
  server/db/migrations/0033_reflective_master_chief.sql, server/src/routes/hr.ts,
  server/src/app.ts, src/features/staff/leave-page.tsx, src/app/router.tsx,
  src/app/layouts/staff-shell.tsx, e2e/pages.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-22 Double-entry finance ledger
- What changed: Added `ledger_accounts`, `journal_entries` and `journal_lines`
  (migration 0032, RLS) with a Ledger page under Finance for finance roles. It has a
  chart of accounts (add, activate/deactivate, delete when unused), balanced journal
  entry posting with multi-line debits and credits, a trial balance and a profit and
  loss report over a date range.
- Verified live: three accounts were created, an unbalanced entry was rejected, two
  balanced entries posted, the trial balance showed ₦700 debits and ₦700 credits with
  Cash at ₦300, and P&L showed ₦500 income, ₦200 expense and ₦300 net. Entries and
  accounts were removed. Typecheck, lint and all 21 e2e tests pass.
- Files touched: server/src/db/schema/ledger.ts, server/src/db/schema/index.ts,
  server/db/migrations/0032_aspiring_ultimatum.sql, server/src/routes/ledger.ts,
  server/src/app.ts, src/features/fees/ledger-page.tsx, src/app/router.tsx,
  src/app/layouts/staff-shell.tsx, e2e/pages.spec.ts, e2e/roles.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-21 Two-factor authentication
- What changed: Added the Better Auth two-factor plugin with `users.two_factor_enabled`
  and the `two_factors` table (migration 0031, RLS). Sign-in now handles the 2FA
  challenge: after a correct password the login page asks for an authenticator code
  (or a backup code) and verifies it before creating the session. The Change password
  page has a two-factor card to set it up (password, secret and backup codes, then a
  code to verify), disable it, and see the current state.
- Verified live: 2FA was enabled for the principal (URI plus 10 backup codes) and
  verified; after sign-out the next login returned `twoFactorRedirect` with the `totp`
  method, a generated code created the session, and disabling it cleared the flag.
  Typecheck, lint and all 21 e2e tests pass.
- Files touched: server/src/db/schema/auth.ts, server/db/migrations/0031_cynical_sabretooth.sql,
  server/src/auth.ts, src/lib/session.ts, src/features/auth/login.tsx,
  src/features/account/change-password-page.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-21 API keys and a read-only integration API
- What changed: Added `api_keys` (migration 0030; only a SHA-256 hash and a short
  prefix are stored) with admin create/list/revoke endpoints and an API keys card in
  Settings that shows the full key once. Added a read-only external API under
  `/api/ext` (students, classes, results) authenticated with
  `Authorization: Bearer <key>` or `X-API-Key`; the key's school becomes the tenant
  and `last_used_at` is updated on each call.
- Verified live: a key was created, listed, used to read 25 students, 9 classes and
  results, then revoked, after which the same key returned 401. The test key was
  removed. Typecheck, lint and all 21 e2e tests pass.
- Files touched: server/src/db/schema/system.ts,
  server/db/migrations/0030_zippy_valeria_richards.sql, server/src/routes/api-keys.ts,
  server/src/routes/ext.ts, server/src/middleware/api-key.ts, server/src/lib/api-key.ts,
  server/src/app.ts, src/features/settings/settings-page.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-21 Platform batch: sessions, data export, PWA shell
- What changed: Added active-session management (`GET /api/account/sessions`,
  `DELETE /api/account/sessions/:id`) with a sessions card on the Change password page
  listing the 20 most recent unexpired sessions, marking the current one and letting the
  user sign out the others. Added CSV data export (`GET /api/export/:entity`, admin) for
  students, guardians, staff, users, classes, subjects, terms, invoices, payments,
  scores, results, attendance, assignments and the audit log, with an Export data page.
  Added an app-shell service worker (`public/sw.js`, registered in production) that
  caches the shell and static assets for offline opening while never caching API
  responses; the existing web manifest makes the app installable.
- Verified live: a second login appeared in the session list, revoking it made its
  cookie return 401, exports returned CSV headers and rows (students 25, classes 9,
  invoices 25, audit log 1243), and an unknown entity returned 404. `dist/sw.js` and
  `dist/favicon.ico` are produced by the build. Typecheck, lint and all 21 e2e tests pass.
- Files touched: server/src/routes/account.ts, server/src/routes/export.ts,
  server/src/app.ts, src/main.tsx, public/sw.js,
  src/features/account/change-password-page.tsx,
  src/features/settings/export-page.tsx, src/app/router.tsx,
  src/app/layouts/staff-shell.tsx, e2e/pages.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-21 Multilingual UI foundation
- What changed: Added a lightweight i18n layer (`LanguageProvider`, `useLanguage`,
  `LanguageSelect`) with English as the source text and starter Hausa, Yoruba and Igbo
  strings. The choice persists in localStorage, and the selector appears on the login
  card, the staff header and the portal header. The login form and the student/parent
  portal navigation and quick links are translated; every other string falls back to
  English.
- Note: the Hausa, Yoruba and Igbo strings are starter content and need review by
  native speakers before they are relied on.
- Verified: typecheck, lint (two react-refresh warnings in i18n.tsx, no errors), build
  and all 21 e2e tests pass.
- Files touched: src/lib/i18n.tsx, src/app/providers.tsx,
  src/features/auth/login.tsx, src/app/layouts/portal-shell.tsx,
  src/app/layouts/staff-shell.tsx, src/features/portal/portal-home.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-21 Parent-teacher conference booking
- What changed: Added `conference_slots` and `conference_bookings` (migration 0029)
  with a Conferences page for teaching staff (publish dated time slots with duration,
  location, capacity and notes; see bookings per slot; delete) and a Conferences page
  in the portal where families book a slot (with an optional discussion note) or cancel.
  Booking is capacity-checked and one per student per slot. The Playwright web server
  now waits on the proxied API health URL (so login cannot race the API), the expect
  timeout is 30s and the test timeout 120s, and portal error states keep their heading.
- Verified live: a slot was published, booked by a student with a note, shown as full
  afterwards, listed in the staff bookings, cancelled and deleted. Typecheck, lint and
  all 21 e2e tests pass.
- Files touched: server/src/db/schema/system.ts,
  server/db/migrations/0029_bored_annihilus.sql, server/src/routes/conferences.ts,
  server/src/app.ts, server/src/middleware/tenant.ts,
  src/features/communications/conferences-page.tsx,
  src/features/portal/conferences-page.tsx, src/app/router.tsx,
  src/app/layouts/staff-shell.tsx, src/app/layouts/portal-shell.tsx,
  src/features/portal/portal-home.tsx, src/features/portal/consent-page.tsx,
  src/features/portal/surveys-page.tsx, src/features/portal/wellbeing-page.tsx,
  e2e/pages.spec.ts, playwright.config.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-21 Surveys for families
- What changed: Added `surveys`, `survey_questions` and `survey_responses` (migration
  0028) with a Surveys page for admins (title, audience, due date, description and a
  question builder for text, 1-5 rating or choice questions; close/reopen, delete and
  per-survey responses) and a Surveys page in the portal where families answer and can
  update their response. Responses are one per user per survey (upsert).
- Verified live: a survey was created with three questions; a student-audience survey
  appeared in the student portal, was answered, showed as submitted and appeared in the
  staff response list, then was deleted. A parent-audience response could not be tested
  without a seeded parent login. Typecheck, lint and all 21 e2e tests pass.
- Files touched: server/src/db/schema/system.ts,
  server/db/migrations/0028_confused_korg.sql, server/src/routes/surveys.ts,
  server/src/app.ts, server/src/middleware/tenant.ts,
  src/features/communications/surveys-page.tsx, src/features/portal/surveys-page.tsx,
  src/app/router.tsx, src/app/layouts/staff-shell.tsx,
  src/app/layouts/portal-shell.tsx, src/features/portal/portal-home.tsx,
  e2e/pages.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-21 Consent forms for families
- What changed: Added `consent_forms` and `consent_responses` (migration 0027) with a
  Consent forms page for admins (create, close/reopen, delete, and per-form responses)
  and a Forms page in the student/parent portal where each form can be accepted or
  declined with an optional note. Responses are one per student per form (upsert), and
  the portal only shows forms for the selected child.
- Verified live: a form was created, listed, accepted by a student with a note, read
  back in the portal and in the staff responses table, then deleted. Typecheck, lint and
  all 21 e2e tests pass.
- Files touched: server/src/db/schema/system.ts,
  server/db/migrations/0027_sharp_paper_doll.sql, server/src/routes/consent.ts,
  server/src/app.ts, server/src/middleware/tenant.ts,
  src/features/communications/consent-page.tsx,
  src/features/portal/consent-page.tsx, src/app/router.tsx,
  src/app/layouts/staff-shell.tsx, src/app/layouts/portal-shell.tsx,
  src/features/portal/portal-home.tsx, e2e/pages.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-21 Parent wellbeing summary in the portal
- What changed: Added `GET /api/support/me` (child-aware) and a Wellbeing page in the
  student/parent portal. It shows behaviour records and points with recent categories,
  the health alert, allergies, blood group, emergency contact, active medications and
  recent clinic visits, open support plans with accommodations, and a counselling
  session count with the latest date but no notes. Added to the portal allowlist, the
  portal nav and the home quick links. The accessibility test now runs with reduced
  motion so axe measures final colors instead of a fading entrance animation.
- Verified live: the student summary returned 200 with the child, behaviour totals,
  health fields, plans and counselling counts. Typecheck, lint, build and the e2e suite
  pass (the a11y test after the reduced-motion fix).
- Files touched: server/src/routes/support.ts, server/src/middleware/tenant.ts,
  src/features/portal/wellbeing-page.tsx, src/features/portal/portal-home.tsx,
  src/app/layouts/portal-shell.tsx, src/app/router.tsx, e2e/pages.spec.ts,
  e2e/a11y.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-21 Curriculum mapping
- What changed: Added `curriculum_topics` (migration 0026) with a Curriculum tab in
  Academics. Academic staff map topics per class level, subject and term with week,
  topic, objectives and notes, then mark each topic planned or covered. Reads are open
  to staff; writes need an academic role.
- Verified live: a JSS1 Mathematics first-term topic was added, listed, marked covered
  and deleted. Typecheck, lint, build and all 21 e2e tests pass.
- Files touched: server/src/db/schema/academics.ts,
  server/db/migrations/0026_eminent_blockbuster.sql, server/src/routes/curriculum.ts,
  server/src/app.ts, src/features/academics/academics-page.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-21 Academic batch: lesson plans, remark bank, exam-body export
- What changed: Added lesson plans and schemes of work (`lesson_plans`, migration 0024)
  with a new Lesson plans tab in Academics: filter by class/subject/term, create plans
  with week, topic, objectives, activities, materials and assessment, approve (admins)
  and delete. Teachers only see their own classes. Added a remark bank (`remark_bank`,
  migration 0025) with a Settings card to manage remarks by role and average range, and
  a Remarks editor on Results that suggests matching bank remarks for each result.
  Added `GET /api/results/export/exam-body`, a best-effort WAEC/NECO-style candidate CSV
  with a button on Results (the official template should be confirmed before use).
- Verified live: a lesson plan was created, listed and deleted; a teacher could not
  self-approve it (stayed draft); a remark was added, listed and deleted. Typecheck,
  lint, build and all 21 e2e tests pass.
- Files touched: server/src/db/schema/academics.ts,
  server/db/migrations/0024_yielding_shaman.sql,
  server/db/migrations/0025_old_blonde_phantom.sql, server/src/routes/lessons.ts,
  server/src/routes/remarks.ts, server/src/routes/results.ts, server/src/app.ts,
  src/features/academics/academics-page.tsx, src/features/settings/settings-page.tsx,
  src/features/results/results-page.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-21 Records batch: ID cards, transfers, alumni, health records
- What changed: Added a printable student ID card (front/back, school crest, photo
  or initials) from `GET /api/students/:id/id-card`. Added transfer-in/out records
  (`student_transfers`, migration 0022) with API and a Transfers tab on the student
  profile. Added an Alumni page for graduated students (`GET /api/alumni`). Added
  health depth (migration 0023): `student_health_profiles` (blood group, allergies,
  conditions, medical alert, emergency contact), `student_immunisations` and
  `student_medications`, with API routes and a Health tab (record form, immunisation
  list, medication list with stop/restart and delete). Health writes are limited to
  admins and nurses.
- Verified live: the ID card returned the student, school and term; a transfer was
  created, listed and deleted; the health profile saved, an immunisation and medication
  were added, the medication was stopped, the record read back, and the test rows were
  removed; alumni returned an empty page cleanly. Typecheck, lint, build and all 21 e2e
  tests pass.
- Files touched: server/src/db/schema/people.ts,
  server/db/migrations/0022_puzzling_psylocke.sql,
  server/db/migrations/0023_lively_tomorrow_man.sql, server/src/routes/students.ts,
  server/src/routes/alumni.ts, server/src/app.ts,
  src/features/students/student-id-card-page.tsx,
  src/features/students/alumni-page.tsx,
  src/features/students/student-profile-page.tsx, src/app/router.tsx,
  src/app/layouts/staff-shell.tsx, e2e/pages.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-20 Audit log viewer and academic transcript
- What changed: Added `GET /api/audit-logs` (admin, paginated, filter by action) and an
  Audit log page under School with a filter and pager. Added
  `GET /api/results/transcript/:studentId` (staff with access, or the student/parent
  themselves) returning the student, school and every published term result, plus a
  printable Transcript page linked from the student profile.
- Verified: typecheck, lint, the build and all 21 e2e tests pass (the audit-log route
  was added to the all-pages sweep).
- Files touched: server/src/routes/audit.ts, server/src/app.ts,
  server/src/routes/results.ts, src/features/settings/audit-log-page.tsx,
  src/features/results/transcript-page.tsx, src/features/students/student-profile-page.tsx,
  src/app/router.tsx, src/app/layouts/staff-shell.tsx, e2e/pages.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-20 Exam taken state in the student portal
- What changed: On the student portal home, an exam with no attempts left now shows a
  "Taken" badge with a check instead of a greyed-out Start button. An in-progress attempt
  gets its own Resume button, and exams that allow more than one attempt show the
  attempts used (for example 1/2).
- Verified: typecheck, lint, the build and the student portal pages e2e pass.
- Files touched: src/features/portal/portal-home.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-20 Password reveal toggle
- What changed: Added `PasswordInput`, a password field with a reveal toggle that
  uses a lightbulb metaphor: the bulb is off while the password is hidden and lights
  up amber with a soft glow while it is visible, with a small pop animation. It is
  used for every password field: login, the current/new/confirm fields on Change
  password, and the setup wizard's admin password. The toggle is a real button with
  `aria-label` and `aria-pressed`, and the field keeps its focus ring and
  `aria-invalid` styling.
- Verified: typecheck, lint, the build and all 21 e2e tests pass; checked in the browser
  that the input switches password -> text -> password. The e2e label lookups were made
  exact because the toggle's accessible name also contains "password".
- Files touched: src/components/ui/password-input.tsx,
  src/features/auth/login.tsx, src/features/account/change-password-page.tsx,
  src/features/setup/setup-wizard.tsx, e2e/*.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-20 CA components scoped to a class arm and term
- What changed: Assessment types now carry `class_id` and `term_id` (migration 0021),
  so a CA component belongs to one arm and term instead of the whole school. A manual
  CA needs the selected class and term, the 40-point CA cap is per class and term, the
  score grid lists only the exam components plus the selected arm's CA components, and
  saving rejects a component from another arm. Assignment posting and CBT score posting
  write and validate within the arm, and results and student statements read only the
  relevant components. The unique name index is now per scope.
- Verified live: "Arm check" added to JSS1 A was invisible in JSS1 B's component list and
  score grid, a cross-arm score save was rejected, JSS1 A filled to 40 and refused more
  while JSS1 B could still add 40, and all test rows were removed. Typecheck, lint, the
  build and all 21 e2e tests pass (the teacher-scope test was made data-independent since
  Ada now has a third class assignment).
- Files touched: server/src/db/schema/academics.ts,
  server/db/migrations/0021_organic_the_call.sql, server/src/routes/assessments.ts,
  assignments.ts, results.ts, students.ts, cbt.ts,
  src/features/assessments/assessments-page.tsx,
  src/features/assignments/assignments-page.tsx, e2e/teacher-scope.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-20 CA component panel styling
- What changed: The CA components on Assessments are now a proper panel: a header with
  points used and remaining, a progress bar toward the 40-point cap, and card tiles for
  each component showing its name, max score and whether it is manual or from an
  assignment. Removal uses an inline confirmation card instead of a text chip.
- Verified: typecheck, lint and the production build pass; checked in the browser at
  1280px.
- Files touched: src/features/assessments/assessments-page.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-20 Top spacing for headerless card content
- What changed: `CardContent` now keeps its top padding when it is the first child of
  a card, and drops it only when something (a header) sits above it. Empty states and
  helper text like "Select a class, subject and term..." no longer sit against the top
  border.
- Verified: typecheck, lint and the production build pass.
- Files touched: src/components/ui/card.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-20 Animated loading mark
- What changed: The loading screen now uses the animated `splash-mark-light.svg` (the
  spinning ring from the brand library) instead of the static mark with a CSS pulse.
- Verified: typecheck, lint and the production build pass.
- Files touched: src/app/guards.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-19 Assignment-driven CA
- What changed: Continuous assessment is now built from posted assignments. CA is a pool
  of 40 points; each posted assignment becomes (or updates) its own CA component, named
  CA1, CA2, CA3... with the weight the teacher chooses. A "Post to CA" / "Update CA"
  control on the assignment submissions panel scales each graded score
  (score / assignment max x weight) into that CA component. The score grid shows the new
  CA columns and the source is marked `assignment`. The fixed CA1/CA2 types were removed
  (migration 0020 resets the CA scores and results, clears exam links to them and adds
  `assessment_types.assignment_id`); setup and the seed now create only the 60-point
  Exam. `CA_TOTAL_MAX = 40` is enforced when posting and when an admin adds a type.
  The Assessments page also has a Manual CA control (name + max) for teaching staff,
  backed by `POST /api/assessments/manual-ca`, so CA scores can be entered without an
  assignment. Each CA component is listed with a remove action (confirm first); the
  `DELETE /api/assessments/manual-ca/:id` endpoint refuses the exam component and
  cascades the component's scores.
- Verified live: a graded 7/10 assignment posted at weight 5 created CA1 (5), updating it
  to 10 gave the student 7.00 in the grid with source `assignment`, and a second post
  past 40 returned "CA is capped at 40. Only 0 point(s) left." Test rows were removed.
  Typecheck, lint, build, 15 unit tests and 21 e2e tests pass.
- Files touched: server/src/db/schema/academics.ts,
  server/db/migrations/0020_gray_gwen_stacy.sql, server/src/lib/assessment.ts,
  server/src/routes/assignments.ts, server/src/routes/assessments.ts,
  server/src/modules/setup.ts, server/src/db/seed.ts,
  src/features/assignments/assignments-page.tsx, src/features/setup/setup-wizard.tsx,
  PROJECT.md
- Approved by owner: yes

### 2026-12-19 Assessments limited to a teacher's own subjects
- What changed: The Assessments subject picker now lists only a teacher's approved
  subject assignments for the selected class and term, instead of every subject. Added
  `GET /api/assessments/my-assignments`, and the score grid now requires the teacher to
  be assigned to that class, subject and term (previously any subject of an assigned
  class could be opened). Teachers land on a term they have assignments in, and the page
  explains when there is no assignment for the chosen class and term. Non-teaching
  roles still see all subjects.
- Verified live: Ada Nwosu (`teacher`) listed her two Mathematics assignments
  (JSS1 A and JSS1 B, first term), the assigned grid returned 200 with 11 students, and
  an unassigned subject returned 403. Typecheck, lint and the all-pages e2e test pass.
- Files touched: server/src/routes/assessments.ts,
  src/features/assessments/assessments-page.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-19 Brand asset library integrated
- What changed: Added the SchoolOS brand v1 library under `public/brand` (logo,
  favicons, social, product and print assets) plus `public/favicon.ico`. `index.html`
  now carries the full SEO head: title, description, canonical, favicon and PWA links,
  web manifest, theme colors, Open Graph, Twitter card and JSON-LD. Added
  `src/components/brand.tsx` (`BrandLogo`, `AppHeaderLogo`, `SchoolCrest`) and used the
  library in the staff and portal headers, the login card, the loading screen, the 404
  page, the CBT exam shell, and the printable report card and fee statement (school
  crest or placeholder, watermark, and the "Powered by SchoolOS" footer).
- Verified: typecheck, lint, the production build and all 21 Playwright e2e tests pass.
- Files touched: public/brand/**, public/favicon.ico, index.html,
  src/components/brand.tsx, src/app/guards.tsx, src/app/router.tsx,
  src/app/layouts/staff-shell.tsx, src/app/layouts/portal-shell.tsx,
  src/app/layouts/exam-shell.tsx, src/features/auth/login.tsx,
  src/features/results/report-card-page.tsx,
  src/features/fees/debtor-statement-page.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-19 Accountant role removed
- What changed: The `accountant` role was merged into `bursar`. Migration 0019 moves any
  users and user_roles rows from accountant to bursar, then recreates the `user_role`
  Postgres enum without accountant. Removed accountant from the server and web role
  lists, staff creation, communications, the demo role seed, the web role labels and
  menu groups, and the bursar dashboard condition. The role e2e test now signs in as a
  plain teacher (`grace@greenfield.test`) because the Ada demo account can carry extra
  roles.
- Verified: typecheck, lint, the production build and all 21 Playwright e2e tests pass;
  the migration was applied to Neon.
- Files touched: server/src/db/schema/enums.ts, server/src/lib/roles.ts,
  server/src/routes/staff.ts, server/src/routes/communications.ts,
  server/src/db/seed-roles.ts, server/db/migrations/0019_brief_blue_shield.sql,
  src/lib/roles.ts, src/features/dashboard/admin-dashboard.tsx, e2e/roles.spec.ts,
  docs/roles.md, PROJECT.md
- Approved by owner: yes

### 2026-12-19 Multiple roles per staff account
- What changed: A staff account can now hold several roles. Added the `user_roles`
  table (migration 0018, RLS and app-role grants) while `users.role` stays the primary
  role that decides the home dashboard. The session middleware loads every role, and
  the API authorization checks (route guards, teacher class scoping, attendance,
  assessments, assignments, CBT, results, announcements, students, users) now match
  against all of them instead of one. New `POST /api/staff/:id/roles` and
  `DELETE /api/staff/:id/roles/:role` endpoints, the staff statement returns the full
  role list, the staff list role filter matches extra roles, and `/api/me` returns
  `roles`. The staff profile's Role and access card lists each role with add/remove
  (primary is changed with the selector), and the web menus, guards and dashboards use
  the full role set.
- Verified: typecheck, lint and the production build pass; 15 unit tests and all 21
  Playwright e2e tests pass; the migration was applied to Neon. Exercised live: the
  principal's `/api/me` returned `school_admin`, Ada Nwosu (`teacher`) gained the
  accountant role through the API (`statement` returned `teacher, accountant`), a
  duplicate was rejected with 409, and removing it returned her to `teacher`.
- Files touched: server/src/db/schema/auth.ts, server/db/migrations/0018_bumpy_millenium_guard.sql,
  server/src/lib/roles.ts, server/src/middleware/session.ts, server/src/middleware/tenant.ts,
  server/src/types.ts, server/src/routes/*, server/src/routes/me.ts, src/lib/session.ts,
  src/lib/roles.ts, src/app/guards.tsx, src/app/layouts/staff-shell.tsx,
  src/features/*, docs/roles.md, PROJECT.md
- Approved by owner: yes

### 2026-12-19 Fee structure list and invoice deletion
- What changed: The Fees page now lists saved fee structures (scope, term, total) and
  lets finance roles delete them, which resolves conflicts when both a level and a
  school-wide structure exist. Level-specific structures still take precedence over
  school-wide ones. Added `DELETE /api/fees/invoices/:id` for invoices without payments,
  with a delete action in the invoice table.
- Verified live: structures listed (a ₦100,000 school-wide and a ₦200,000 JSS1 one), a
  temporary structure was created and deleted, and an unpaid invoice was deleted
  through the API.
- Files touched: server/src/routes/fees.ts, src/features/fees/fees-page.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-19 School-wide fee structures
- What changed: A fee structure can now be school-wide (`classLevelId` null,
  migration 0017). Invoice resolution prefers a class-level structure and falls back to
  the school-wide one, generation reports how many students were skipped for having no
  structure, and the Fees structure form offers "All classes (whole school)".
- Verified live: a school-wide structure for the second term let whole-school generation
  create 25 invoices with 0 skipped for missing structure, and a student saw the new
  invoice in the portal. The invoices and structure were removed afterwards.
- Files touched: server/src/db/schema/fees.ts,
  server/db/migrations/0017_lucky_squadron_supreme.sql, server/src/lib/billing.ts,
  server/src/routes/fees.ts, src/features/fees/fees-page.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-19 Invoice generation and fee filters by class level
- What changed: Invoice generation now selects a class level (or the whole school)
  instead of an arm, since fee structures are per level. The invoices list and the
  debtor report/export also accept a class level filter. The Fees page selector lists
  levels (JSS1, JSS2...) with an "All classes (whole school)" option, and the generate
  button says what it will do.
- Verified live: generating for JSS1 covered 21 students (11 created, 10 skipped), a
  second run created 0 and skipped 21, and the level filter and debtor export returned
  21. The generated invoices were removed afterwards.
- Files touched: server/src/routes/fees.ts, src/features/fees/fees-page.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-19 Assignment approval workflow
- What changed: `teacher_assignments` gained a status (approved, pending, rejected) with
  requester/approver fields (migration 0016). The dean of studies creates pending subject
  assignments; the principal approves or rejects them, and only approved assignments
  grant a teacher access. Form-teacher assignment is limited to the principal (or school
  admin). The staff profile shows status badges with approve/reject, the Classes
  form-teacher control is read-only for other roles, and the Attendance picker explains
  when no form class is assigned.
- Verified live: a dean-created assignment was pending and invisible to the teacher; the
  dean could not set a form teacher (403); the principal approved it (the teacher saw the
  class), rejected it (the teacher lost it), and set a form teacher. Everything was
  cleaned up.
- Files touched: server/src/db/schema/people.ts,
  server/db/migrations/0016_pink_blazing_skull.sql, server/src/lib/teacher-scope.ts,
  server/src/routes/staff.ts, server/src/routes/academics.ts,
  src/features/staff/staff-profile-page.tsx,
  src/features/academics/academics-page.tsx,
  src/features/attendance/attendance-page.tsx, docs/roles.md, PROJECT.md
- Approved by owner: yes

### 2026-12-19 Attendance limited to the form class
- What changed: The Attendance page now lists only classes where a teacher is the form
  teacher, and the teacher dashboard's "Attendance today" uses homeroom classes (with
  the school-timezone date) instead of every subject class.
- Verified: ada (no form class) sees no class in the Attendance picker (JSS1 B is
  excluded) and has no attendance card; `e2e/teacher-scope.spec.ts` covers the picker.
  21 e2e tests and 15 unit tests pass.
- Files touched: server/src/routes/dashboard.ts,
  src/features/attendance/attendance-page.tsx,
  src/features/dashboard/teacher-dashboard.tsx, e2e/teacher-scope.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-19 Form teachers and subject teachers
- What changed: Added `PATCH /api/academics/classes/:id` (form teacher, capacity) and a
  Form teacher selector on each class in Academics, exposing the existing
  `classTeacherId`. Attendance writes are now limited to the class's form teacher (plus
  academic leadership); subject teachers keep read access. The two relationships stay
  independent, matching Nigerian schools where every form teacher is a subject teacher
  somewhere but not every subject teacher is a form teacher.
- Verified live: with ada made form teacher of JSS1 A while remaining only a subject
  teacher in JSS1 B, she could read both rosters, marked JSS1 A attendance (200) and got
  403 for JSS1 B. The form teacher was restored to none.
- Files touched: server/src/routes/academics.ts, server/src/routes/attendance.ts,
  src/features/academics/academics-page.tsx, docs/roles.md, PROJECT.md
- Approved by owner: yes

### 2026-12-19 Teacher-scoped class filters
- What changed: `/api/academics/classes` now returns only a teacher's assigned
  classes (plus homeroom), so every class filter follows the same scope. The Students
  page drops the "All classes" option for teachers and defaults to their first class.
- Verified: a teacher with JSS1 A and B saw exactly those two classes in the API and in
  the Students filter (no All classes), while an admin still saw all 9. Added
  `e2e/teacher-scope.spec.ts`.
- Files touched: server/src/routes/academics.ts,
  src/features/students/students-page.tsx, e2e/teacher-scope.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-19 Teacher class scoping and staff assignments
- What changed: Added staff teaching-assignment management
  (`POST /api/staff/:id/assignments`, `DELETE /api/staff/assignments/:id`) and a form on
  the staff profile's Teaching tab. Teachers are now limited to their own classes
  (assignment classes plus homeroom) across the students list and profile statement,
  attendance registers/summary/export, the assessment grid, assignments
  (list/create/submissions/grade/delete) and CBT exam creation.
- Verified live: a temporary teacher assigned to JSS1 A saw only that class's students,
  while JSS1 B returned 403 for the statement, attendance, assessment grid and
  assignment creation; a JSS2 CBT exam was refused while a JSS1 one was allowed. The
  test staff, assignment and exam were cleaned up.
- Files touched: server/src/lib/teacher-scope.ts, server/src/routes/staff.ts,
  students.ts, attendance.ts, assessments.ts, assignments.ts, cbt.ts,
  src/features/staff/staff-profile-page.tsx, docs/roles.md, PROJECT.md
- Approved by owner: yes

### 2026-12-18 Role-specific dashboards
- What changed: Added a leadership dashboard for the principal, vice principal and dean
  (enrollment bars, attendance, fee collection, average result, live exams), a registrar
  dashboard (applications by stage, recent applications), and a support dashboard for
  counsellors and nurses backed by a new `GET /api/dashboard/support` (behaviour, clinic,
  counselling and plan counts with recent records). The dashboard switch now routes by
  role.
- Verified: signed in as the demo principal, teacher, bursar and counsellor and checked
  each dashboard and menu; the role e2e test covers all four.
- Files touched: server/src/routes/dashboard.ts,
  src/features/dashboard/role-dashboards.tsx,
  src/features/dashboard/admin-dashboard.tsx, e2e/roles.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-18 Role logins and the access matrix
- What changed: Fixed the staff route guard, which still only accepted the original
  five roles and sent new roles (principal, dean, nurse, bursar...) into a redirect
  loop; it now uses the full staff catalog. Refined the menu groups so each role sees
  its workspace (registrar gets Admissions, the dean gets Analytics, support staff and
  finance can open Students). Added a committed `db:seed-roles` script that provisions
  one demo login per staff role, `docs/roles.md` with the matrix and credentials, and a
  role-menu e2e test.
- Verified: signed in as the demo principal (People, Academics, Fees, Operations, no
  Platform), a teacher (no Fees or Operations) and the bursar (Fees, no Academics); the
  new role spec passes.
- Files touched: src/lib/session.ts, src/lib/roles.ts, src/app/layouts/staff-shell.tsx,
  server/src/db/seed-roles.ts, server/package.json, docs/roles.md, e2e/roles.spec.ts,
  e2e/flows.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-18 Grouped navigation menus
- What changed: The horizontal staff nav is now grouped dropdowns (People, Academics,
  Finance, Operations, School), with Dashboard and Analytics as direct links and
  single-item groups rendered as plain links. The mobile menu is grouped too. The portal
  nav wraps instead of scrolling. Dropdowns close on outside click, Escape and item
  selection, with `aria-expanded`, `aria-haspopup` and `role="menu"`. The e2e helpers now
  open the group first, and login waits have longer dev-latency timeouts.
- Verified: typecheck, lint, build and all 19 e2e tests pass.
- Files touched: src/app/layouts/staff-shell.tsx, src/app/layouts/portal-shell.tsx,
  e2e/flows.spec.ts, e2e/smoke.spec.ts, e2e/a11y.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-18 Horizontal navigation across staff and portal
- What changed: Replaced the staff vertical sidebar and the portal's mobile-only bottom
  bar with one horizontal top navigation in both shells (role- and feature-filtered,
  scrollable on small screens, with a mobile menu in the staff app). The portal nav now
  includes every portal page. Change password and Sign out sit together in the header
  account cluster on both, with loading states.
- Verified: typecheck, lint, build and all 19 e2e tests (including the mobile overflow
  sweep) pass.
- Files touched: src/app/layouts/staff-shell.tsx, src/app/layouts/portal-shell.tsx,
  src/features/portal/portal-home.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-18 Strict password change and portal link cleanup
- What changed: Users without a temporary password must now enter their current password
  again (enforced on the API and shown in the form); the simplified new + confirm form
  remains only while `mustChangePassword` is set. Removed the key icon from the portal
  header and added a quiet Change password link at the bottom of the portal home.
- Verified: the admin session (`mustChangePassword` false) got 400 with no current
  password and 400 with a wrong one. Typecheck, lint and build pass.
- Files touched: server/src/routes/account.ts,
  src/features/account/change-password-page.tsx, src/app/layouts/portal-shell.tsx,
  src/features/portal/portal-home.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-18 Password change without the current password
- What changed: The Change password page now asks only for the new password and a
  confirmation. The API keeps the current-password check when one is sent, but otherwise
  updates the credential hash from the authenticated session, clears
  `mustChangePassword` and the lockout counters, and writes an audit entry.
- Verified: with a throwaway user, changing TempPass@123 to FreshPass@456 returned ok,
  the session flag cleared, the new password logged in and the old one returned 401. The
  test user was removed. Typecheck, lint and build pass.
- Files touched: server/src/routes/account.ts,
  src/features/account/change-password-page.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-18 Change password flow
- What changed: Added the Change password page (current, new and confirm fields with an
  inline mismatch error) using the existing `/api/account/change-password` endpoint,
  routed for any signed-in user. Login now sends a user with a temporary password to that
  page, and the staff sidebar and portal header link to it. The page shows a notice while
  a temporary password is in use.
- Verified: the session returns `mustChangePassword` (true for the demo student), the
  route passes in the all-pages sweep, and typecheck, lint and build pass.
- Files touched: src/features/account/change-password-page.tsx, src/app/router.tsx,
  src/features/auth/login.tsx, src/app/layouts/staff-shell.tsx,
  src/app/layouts/portal-shell.tsx, e2e/pages.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-18 Loading states on async buttons
- What changed: `Button` now has a `loading` prop that shows a spinning loader,
  disables the control and sets `aria-busy`. Every pending-disabled button in the app
  was swept to use it (26 files), and pending states were added to sign-out in the
  staff and portal shells, stop impersonating, the SSO buttons and mark-all-read.
  Existing "Saving..." text is kept where it was already there.
- Verified: typecheck, lint, build and 19 e2e tests pass.
- Files touched: src/components/ui/button.tsx, 26 feature files, staff and portal
  shells, login, admin dashboard, PROJECT.md
- Approved by owner: yes

### 2026-12-18 Motion and interaction polish
- What changed: Added a small motion system in `index.css` (motion tokens, page,
  rise, fade and pop keyframes, stagger delays, card lift, and reduced-motion support).
  Applied page transitions to the staff, portal and exam shells, staggered entrances on
  the dashboards, analytics and portal links, entrance animations on the login and
  public form, button hover/press effects, input focus transitions, card shadow
  transitions, and gradient accent bars in the staff sidebar and portal header.
- Verified: typecheck, lint, build and all 19 e2e tests pass (including the mobile
  overflow sweep); `prefers-reduced-motion` disables the movement.
- Files touched: src/index.css, src/components/ui/button.tsx, input.tsx, card.tsx,
  src/app/layouts/staff-shell.tsx, portal-shell.tsx, exam-shell.tsx,
  src/features/dashboard/*, src/features/analytics/analytics-page.tsx,
  src/features/portal/portal-home.tsx, src/features/auth/login.tsx,
  src/features/admissions/apply-page.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-18 Portal back links and mobile responsiveness
- What changed: Added a "Back to portal" link on every portal subpage (attendance,
  results, fees, assignments, timetable, services), since the portal has no sidebar on
  desktop. Fixed horizontal overflow by giving grids that only had large-screen columns
  an explicit `grid-cols-1` (Academics, fee reports), and made the portal fee cards stack
  below 360px with wrapping money text and a wrapping invoice row.
- Verified: a new Playwright mobile sweep at 375x667 checks every staff and portal page
  for horizontal overflow (document and body scroll width). All 19 e2e tests pass and
  the build passes.
- Files touched: src/components/portal-back.tsx, src/features/portal/*,
  src/features/academics/academics-page.tsx, src/features/fees/fees-page.tsx,
  e2e/mobile.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-17 Student online payment entry point
- What changed: The portal fees page now has a Pay online action on each unpaid
  invoice that starts checkout and redirects to the provider. The portal role gate now
  allows the checkout endpoint, which previously returned 403 to students.
- Verified live: before the gate fix the student got 403; after it the request reaches
  Paystack and returns 503 because no key is configured. A full payment cannot be tested
  without live/test keys.
- Files touched: src/features/portal/fees-page.tsx, server/src/middleware/tenant.ts,
  PROJECT.md
- Approved by owner: yes

### 2026-12-17 CBT analytics charts
- What changed: The per-exam analytics panel now renders charts instead of a text line: a
  donut for attempt outcomes (submitted, in progress, not taken) and a bar chart for
  average, highest and lowest scores, with a text summary as the accessible fallback.
  Chart type and accessibility choices came from the ui-ux-pro-max skill (Recharts,
  direct labels, no color-only meaning).
- Verified: the CBT e2e flow opens Analytics and finds the chart panel; typecheck, lint
  and build pass.
- Files touched: src/features/cbt/cbt-page.tsx, e2e/flows.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-17 Discount recalculation on existing invoices
- What changed: Extracted the discount math into `applyDiscounts` and added
  `POST /api/fees/discounts/reapply` (student and term), which rebuilds the fee and
  discount lines and updates the total and balance of unpaid invoices, skipping paid or
  cancelled ones. The student profile's Discounts card has a "Reapply to unpaid invoices"
  action, and the invoice list now returns the student id.
- Verified live: an invoice at ₦200,000 became ₦180,000 with a discount line after
  reapply, stayed ₦180,000 on a second run (no duplicate line), and went back to ₦200,000
  after the discount was deleted and reapplied. Generated test invoices were removed.
  Typecheck, lint, build and 17 e2e tests pass.
- Files touched: server/src/lib/billing.ts, server/src/routes/fees.ts,
  src/features/students/student-profile-page.tsx, docs/remaining-gaps.md, PROJECT.md
- Approved by owner: yes

### 2026-12-17 CBT result release controls
- What changed: Exams have a `resultsReleased` flag (migration 0015). Until it is set, a
  student's submit response and attempt view hide the score, max score and correct count.
  Staff toggle release per exam from the CBT list, and the exam room tells the student the
  score will be released by the teacher.
- Verified live: a student submitted an exam and got no score, the attempt view showed no
  score, and after release it showed 0.00 of 1.00. The test exam and question were removed.
  17 e2e tests and the build pass.
- Files touched: server/src/db/schema/cbt.ts, server/db/migrations/0015_cloudy_gravity.sql,
  server/src/routes/cbt.ts, src/features/cbt/cbt-page.tsx,
  src/features/cbt/exam-room.tsx, docs/remaining-gaps.md, PROJECT.md
- Approved by owner: yes

### 2026-12-17 Operations in the portal
- What changed: Added `GET /api/operations/me` (child-aware) and a portal Services page
  showing the child's transport route, stop, driver and fare, hostel room and bed, and
  active library loans, with a quick link on the portal home.
- Verified live: created a route, stop, transport assignment, hostel, room, allocation
  and library loan for a student; the student's `/me` returned all of them; every test
  record was deleted afterwards. 13 e2e tests and the build pass.
- Files touched: server/src/routes/operations.ts, server/src/middleware/tenant.ts,
  src/features/portal/services-page.tsx, src/features/portal/portal-home.tsx,
  src/app/router.tsx, e2e/pages.spec.ts, docs/remaining-gaps.md, PROJECT.md
- Approved by owner: yes

### 2026-12-17 Public application form
- What changed: Added unauthenticated public endpoints for the school's class levels and
  an application submission (auto application number, honeypot spam field), plus an
  `/apply` page and a link from the login page. Staff see the application in the
  admissions queue with source `online`.
- Verified live: application APP-2026-0001 appeared for staff with status new and
  source online; the honeypot returned a fake success without creating a row; the test
  row was removed. The public page e2e passes, as do typecheck and the build.
- Files touched: server/src/routes/public.ts, server/src/app.ts,
  src/features/admissions/apply-page.tsx, src/app/router.tsx,
  src/features/auth/login.tsx, e2e/pages.spec.ts, docs/remaining-gaps.md, PROJECT.md
- Approved by owner: yes

### 2026-12-17 Portal timetable and make-up entry
- What changed: Added `GET /api/timetable/me` (child-aware) and a portal timetable page
  with a quick link on the portal home. Incomplete results on the student profile now
  link each missing subject straight to the Assessments page with class, subject and
  term prefilled (the page reads search params).
- Verified live: a JSS1 A timetable period appeared in the student's `/me` response and
  was removed afterwards. 16 e2e tests and the build pass.
- Files touched: server/src/routes/timetable.ts, server/src/app.ts,
  server/src/middleware/tenant.ts, src/features/portal/timetable-page.tsx,
  src/features/portal/portal-home.tsx, src/app/router.tsx,
  src/features/assessments/assessments-page.tsx,
  src/features/students/student-profile-page.tsx, e2e/pages.spec.ts,
  e2e/flows.spec.ts, docs/remaining-gaps.md, PROJECT.md
- Approved by owner: yes

### 2026-12-17 Server fee exports and automatic library fines
- What changed: Added server-side CSV exports for the fee collection and debtor reports
  (the Fees buttons now download from the API), with the report queries shared through
  helpers. Library loans now show overdue days and the estimated fine, and returning a
  book records the fine from the school's `libraryFinePerDayKobo` setting (added to
  Settings) unless one is given.
- Verified live: the debtor export returned a header plus 10 rows and the collection
  export a class row; a loan due 7 days ago with a ₦100/day rate showed 7 overdue days and
  ₦700, and the return recorded ₦700. The test book was removed and the setting reset.
  16 e2e tests and 15 unit tests pass.
- Files touched: server/src/routes/fees.ts, server/src/routes/operations.ts,
  server/src/routes/settings.ts, src/features/fees/fees-page.tsx,
  src/features/operations/library-tab.tsx, src/features/settings/settings-page.tsx,
  docs/remaining-gaps.md, PROJECT.md
- Approved by owner: yes

### 2026-12-17 Full feature-flag enforcement and attendance edit window
- What changed: Enforced the remaining flags (fees, report cards, SMS sending, custom
  branding and the parent portal) on the API, and hid disabled modules in the staff and
  portal menus, the report card link and the SMS channel option. Attendance saves now
  honor the school's `attendanceEditWindowDays` setting from Settings, on top of
  rejecting future dates.
- Verified live: with four flags disabled, `/api/config` reported false, the fees API
  and report card returned 403, and SMS send and a logo change returned 400; the flags
  were restored. With a 1-day window, an 11-day-old register returned 400 while today's
  register saved and cleared; the window was restored to 2. 16 e2e tests and 15 unit
  tests pass.
- Files touched: server/src/lib/features.ts, server/src/routes/fees.ts, results.ts,
  communications.ts, settings.ts, attendance.ts, server/src/lib/portal.ts,
  src/app/layouts/staff-shell.tsx, src/app/layouts/portal-shell.tsx,
  src/features/results/results-page.tsx,
  src/features/communications/communications-page.tsx, docs/remaining-gaps.md,
  PROJECT.md
- Approved by owner: yes

### 2026-12-17 Sweep: persistence, CBT override, all-route e2e, gap plan
- What changed: The portal remembers the selected child in localStorage. Admin roles
  can override CBT-sourced assessment scores (the score becomes manual). Attendance
  rejects future dates. Added an all-route Playwright sweep (every staff and portal
  page) and `docs/remaining-gaps.md`, which lists every unfinished item with its
  blocker and plan. Stale known issues were corrected.
- Verified: 16 e2e tests pass (all routes, interaction flows, smoke, accessibility),
  15 unit tests pass, and typecheck, lint and build pass.
- Files touched: src/app/layouts/portal-shell.tsx,
  server/src/routes/assessments.ts, server/src/routes/attendance.ts,
  src/features/assessments/assessments-page.tsx, e2e/pages.spec.ts,
  docs/remaining-gaps.md, PROJECT.md
- Approved by owner: yes

### 2026-12-17 Class-subject mapping management
- What changed: Added `GET /api/academics/class-subjects?classId=` and
  `PUT /api/academics/class-subjects` (replace a class's subject list in one
  transaction), plus a Subjects panel on each class in the Academics Classes tab with
  checkboxes and a save action.
- Verified live: replaced a class's 6 mapped subjects with 2 and read them back, then
  restored the original 6. Typecheck, lint, build, 15 unit tests and the e2e flows pass.
- Files touched: server/src/routes/academics.ts,
  src/features/academics/academics-page.tsx, e2e/flows.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-17 SSO plumbing
- What changed: Added optional Google and Microsoft social providers to Better Auth with
  account linking by trusted email, credential-gated env vars, SSO flags in
  `/api/config`, and provider buttons on the login page (only shown when configured).
  The login page starts the flow through `POST /api/auth/sign-in/social` and follows the
  returned URL.
- Verified: with no credentials the config reports both providers false, the buttons are
  hidden, password login still works, and the login/portal accessibility checks pass.
  The live provider flow cannot be tested without OAuth credentials.
- Files touched: server/src/env.ts, server/src/auth.ts, server/src/routes/config.ts,
  src/lib/session.ts, src/features/auth/login.tsx, .env.example, docs/deployment.md,
  PROJECT.md
- Approved by owner: yes

### 2026-12-17 Platform: analytics, exports and enforced feature flags
- What changed: Added `hasFeature`/`requireFeature` and enforced flags on the CBT,
  assignments, communications and operations routers. `/api/config` now returns the
  school's flags and the staff menu hides disabled modules. Added
  `GET /api/analytics/overview` (enrollment by level, term attendance rate, fee
  collection, average result and CBT counts) with an Analytics page and enrollment
  chart, and `GET /api/results/export` (CSV with per-subject score and grade, total,
  average and status) with an Export CSV button on Results.
- Verified live: analytics returned 20 students, 4 staff, attendance 100%, collection
  0%, average result 8.47, 10 published and 1 exam with 1 submitted attempt; the export
  produced 10 student rows with a subject header. Disabling communications made
  `/api/config` report false and the API return 403 while CBT stayed 200; the flag was
  then removed. 15 unit tests, build and 10 e2e flows pass.
- Files touched: server/src/lib/features.ts, server/src/routes/config.ts,
  server/src/routes/cbt.ts, assignments.ts, communications.ts, operations.ts,
  server/src/routes/analytics.ts, server/src/app.ts, server/src/routes/results.ts,
  src/lib/session.ts, src/app/layouts/staff-shell.tsx,
  src/features/analytics/analytics-page.tsx, src/features/results/results-page.tsx,
  src/app/router.tsx, e2e/flows.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-17 Student support: behaviour, health, counselling, plans
- What changed: Added behaviour incidents, health visits, counselling sessions and
  support plans with RLS (migration 0014) and `/api/support` endpoints (list per
  student, create, delete, and close/reopen plans) guarded by role. The student profile
  has a Support tab with the four record types, their forms and a plan status toggle,
  and the statement returns them all.
- Verified live: created one record of each type, the statement returned all four, a
  plan was closed, and deleting them left zero. Typecheck, lint, 15 unit tests, build
  and the e2e flows pass.
- Files touched: server/src/db/schema/support.ts, server/src/db/schema/index.ts,
  server/db/migrations/0014_pale_mockingbird.sql, server/src/routes/support.ts,
  server/src/routes/students.ts, server/src/app.ts,
  src/features/students/student-profile-page.tsx, e2e/flows.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-17 Operations: library, transport, hostel, inventory
- What changed: Added 10 operations tables with RLS (migration 0013) and
  `/api/operations` endpoints: library books and loans (availability check, return),
  transport routes, stops and student assignments, hostels, rooms and bed allocations
  (capacity check), and inventory items with stock movements. Added a tabbed Operations
  page and a menu entry.
- Verified live: a book was lent once and a second loan was rejected (400), then it was
  returned; a route with a stop and a student assignment listed correctly; a full hostel
  room rejected a second allocation (400); inventory went 10 to 7 to 5 and an overdraw
  was rejected (400). Test records were removed. 15 unit tests, build and 9 e2e flows
  pass.
- Files touched: server/src/db/schema/operations.ts,
  server/src/db/schema/index.ts, server/db/migrations/0013_thick_crystal.sql,
  server/src/routes/operations.ts, server/src/app.ts, src/features/operations/*,
  src/app/router.tsx, src/app/layouts/staff-shell.tsx, e2e/flows.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-17 Finance depth: discounts, expenses, exports
- What changed: Added discount CRUD and expense CRUD to the fees API, applied term
  discounts (percent or fixed, capped at the gross) when invoices are created through the
  shared billing helper, and made class invoice generation use that same helper. The
  report summary now includes expenses (filtered to the term dates) and the net. The
  student profile Fees tab manages discounts, the Fees page has an Expenses card, and
  both report tables export to CSV in the browser.
- Verified live: a 10% discount gave one JSS1 B student an invoice of ₦180,000 with a
  -₦20,000 discount line while others stayed at ₦200,000; an in-term expense made the
  report show expenses ₦5,000 and net -₦5,000. Test invoices, discount and expense were
  cleaned up. 15 unit tests, build and 8 e2e flows pass.
- Files touched: server/src/db/schema/fees.ts,
  server/db/migrations/0012_large_paibok.sql, server/src/lib/billing.ts,
  server/src/routes/fees.ts, server/src/routes/students.ts,
  src/features/students/student-profile-page.tsx,
  src/features/fees/fees-page.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-17 Admissions funnel and student documents
- What changed: Added `applications` and `student_documents` with RLS (migration 0011).
  Extracted the enrollment transaction into `server/src/lib/enrollment.ts` so both the
  Students API and the new `POST /api/applications/:id/enroll` use it. Added the
  applications API (list/search/filter, create with an auto number, status update,
  enroll), an Admissions page with the applicant form, status controls and inline
  enrollment, student document add/delete, a Documents tab, photo display and a photo
  URL field on the student edit form.
- Verified live: APP-2026-0001 created, set to offered, enrolled into JSS1 A
  (GRE/2026/0021 with a temp password) and marked accepted with a student id; a photo
  document set the statement photo and was removed and reverted. Test data was cleaned
  up. 15 unit tests, build and 8 e2e flows pass.
- Files touched: server/src/db/schema/people.ts,
  server/db/migrations/0011_aromatic_carmella_unuscione.sql,
  server/src/lib/enrollment.ts, server/src/routes/students.ts,
  server/src/routes/applications.ts, server/src/app.ts,
  src/features/admissions/admissions-page.tsx,
  src/features/students/student-profile-page.tsx, src/app/router.tsx,
  src/app/layouts/staff-shell.tsx, e2e/flows.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-17 Communications (in-app, SMS, email)
- What changed: Added `message_templates` and `message_log` with RLS (migration 0010),
  a messaging provider (Termii SMS, SendGrid email, in-app notifications) and
  `/api/communications` endpoints for templates, sending to a class, a role or everyone,
  and the log. Added the Communications page (compose, templates, message log) and the
  optional provider environment keys.
- Verified live: in-app to teachers created 3 notifications; SMS to a class queued 5
  guardians with phones and skipped 10 students without phones, logged with "TERMII_API_KEY
  is not set"; template create/list/delete worked. Test logs and notifications were
  cleaned up. 15 unit tests, build and 7 e2e flows pass.
- Files touched: server/src/db/schema/system.ts,
  server/db/migrations/0010_fast_rick_jones.sql, server/src/env.ts,
  server/src/lib/messaging.ts, server/src/routes/communications.ts, server/src/app.ts,
  src/features/communications/communications-page.tsx, src/app/router.tsx,
  src/app/layouts/staff-shell.tsx, e2e/flows.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-17 Timetable and assignments/LMS
- What changed: Added timetable CRUD on the existing `timetable_slots` table with class
  and teacher overlap checks, plus a Timetable tab in Academics (class/term filter,
  weekly grid, add and delete periods). Added the assignments module: `assignments` and
  `assignment_submissions` with RLS (migration 0009), staff APIs to create/list/delete,
  view the roster with submissions and grade, and portal APIs to list a child's
  assignments and let a student submit. Added a staff Assignments page and a portal
  "Work" page with a 5-item bottom nav.
- Verified live: timetable create, class clash 409, teacher clash 409, end-before-start
  400, list and delete. Assignment lifecycle: created, roster of 10, student saw and
  submitted, staff saw the content, graded 8 with feedback, student saw the grade,
  resubmit after grading 400, deleted. 15 unit tests, build and 7 e2e flows pass.
- Files touched: server/src/db/schema/academics.ts, server/db/migrations/0009_*,
  server/src/routes/academics.ts, server/src/routes/assignments.ts, server/src/app.ts,
  server/src/middleware/tenant.ts, src/features/academics/academics-page.tsx,
  src/features/assignments/assignments-page.tsx,
  src/features/portal/assignments-page.tsx, src/app/router.tsx,
  src/app/layouts/staff-shell.tsx, src/app/layouts/portal-shell.tsx,
  e2e/flows.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-17 Role-based menus and school roles
- What changed: Expanded `user_role` to 15 roles (principal, vice principal, dean of
  studies, registrar, accountant, librarian, counselor and nurse, plus the existing
  ones). Added shared role groups on the API and the web app and applied them to route
  guards across academics, students, staff, assessments, results, CBT, fees, dashboard,
  announcements, settings and users. The staff menu is grouped (Overview, People,
  Academics, Finance, School) and filtered per role, the sidebar shows the signed-in
  role, and Staff forms use the full role list. Accountants get the bursar dashboard.
- Verified: a teacher got 403 creating a subject while the admin got 200; a student kept
  portal access (200 on children) and got 403 on academics. Typecheck, lint, 15 unit
  tests, build and 6 e2e flows pass.
- Files touched: server/src/db/schema/enums.ts,
  server/db/migrations/0008_bouncy_tyger_tiger.sql, server/src/lib/roles.ts,
  server/src/routes/{academics,students,staff,assessments,results,cbt,fees,dashboard,announcements,settings,users}.ts,
  src/lib/roles.ts, src/app/layouts/staff-shell.tsx, src/features/staff/staff-page.tsx,
  src/features/dashboard/admin-dashboard.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-17 Staff profiles and student editing
- What changed: Added `GET /api/staff/:id/statement` (profile, teaching assignments,
  activity and counts) and a staff profile page with Overview, Teaching and Activity
  tabs, linked from the Staff list. Added an Edit form on the student profile (name,
  class, status, gender, dates, phone, email); the student update endpoint now accepts
  status and keeps the user status in step.
- Verified live: the staff statement returned the profile with 2 assignments; a student
  phone edit appeared in the statement and was reverted. Typecheck, lint, build and the
  6 e2e flows pass.
- Files touched: server/src/routes/staff.ts, server/src/routes/students.ts,
  src/features/staff/staff-profile-page.tsx, src/features/staff/staff-page.tsx,
  src/features/students/student-profile-page.tsx, src/app/router.tsx,
  e2e/flows.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-17 Competitor gap analysis
- What changed: Added `docs/competitor-gap-analysis.md` comparing 15 school management
  systems and listing gaps by area with a suggested roadmap. Live web research was
  unavailable in this environment (HTTP 402), so product strengths come from working
  knowledge and are marked for re-checking.
- Files touched: docs/competitor-gap-analysis.md, PROJECT.md
- Approved by owner: yes

### 2026-12-17 CBT duration as hours and minutes
- What changed: Replaced the single duration number with labelled Hours and Minutes
  inputs (default 0 hours 30 minutes). The total is validated to 5 minutes to 4 hours
  before creating, and the API still receives the total in minutes.
- Verified: typecheck, lint, build and the CBT e2e flow pass; the flow checks the
  hours/minutes inputs and the 30-minute default.
- Files touched: src/features/cbt/cbt-page.tsx, e2e/flows.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-17 CBT duration placeholder and kind selector
- What changed: The duration input now shows a "Duration (minutes)" placeholder, and the
  small test/exam dropdown beside it was removed. The exam kind is derived from the
  selected assessment component (`isExam`), so the CA/exam choice happens in one place.
  The component options now say `(CA)` or `(exam)` and show the max score.
- Verified: typecheck, lint, build and the CBT e2e flow pass; the flow asserts the
  placeholder is visible and the old selector is gone.
- Files touched: src/features/cbt/cbt-page.tsx, e2e/flows.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-17 Subject CSV import
- What changed: Added `GET /api/academics/subjects/import/template` and
  `POST /api/academics/subjects/import`. Rows are validated (name, code, optional
  category), codes are uppercased, and duplicates within the CSV or existing codes are
  rejected all-or-nothing. The single-add form is kept. The Subjects tab now has a styled
  file input, paste area, template link, row errors and a success message.
- Verified live: imported Further Mathematics (FMT) and Yoruba Language (YOR), both
  appeared in the subject list, re-importing FMT returned 422, and the test subjects were
  deleted. Typecheck, lint, build and 4 e2e flows pass.
- Files touched: server/src/routes/academics.ts,
  src/features/academics/academics-page.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-17 CBT exams by class level and natural class order
- What changed: Creating a CBT exam now selects class levels (JSS1) instead of arms. The
  API expands each level to every arm, so all students in the class write the same exam,
  and exam creation now runs in one transaction. Class level and class lists are sorted
  naturally (JSS1, JSS2, JSS10) for every consumer, including the promotion plan.
- Verified live: an exam created for JSS1 produced exam class rows for JSS1 A and JSS1 B,
  and the levels endpoint returned JSS1 through SS3 in order. The test exam was removed.
  15 unit tests, build and 4 e2e flows pass.
- Files touched: server/src/lib/sort.ts, server/src/lib/sort.test.ts,
  server/src/routes/academics.ts, server/src/routes/cbt.ts,
  src/features/cbt/cbt-page.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-17 Logic audit: attendance, assessments, results, CBT
- What changed: Attendance now uses one school-timezone date helper (Africa/Lagos),
  validates that marked students belong to the class, and can clear a mark. The
  dashboard's "today" rate is filtered to today, the portal attendance is scoped to the
  current term, and per-student term totals include the end date. Assessments gained
  `score_locks` (migration 0007) so a class/subject/term lock holds even with no scores;
  the grid reports it, saves are rejected while locked, and entries are checked against
  the class roster. Results: recompute clears `withheld`, and publish re-evaluates
  withholding from current invoice balances, so a student who pays can be published
  later. CBT: answer saves are rejected after the attempt expires, and starting enforces
  the exam start/end window.
- Verified live: the dashboard today count went from 0 to 1 after one register save (not
  the all-time 30), saved and cleared marks showed correctly in the roster and summary,
  and locking an empty score grid made the grid locked with a save returning 422; unlock
  restored it. 12 unit tests (date, shuffle, RLS, setup, payments), build and 4 e2e flows
  pass.
- Files touched: server/src/lib/date.ts, server/src/lib/date.test.ts,
  server/src/routes/attendance.ts, dashboard.ts, assessments.ts, results.ts, cbt.ts,
  server/src/db/schema/academics.ts, server/db/migrations/0007_military_ben_urich.sql,
  src/features/attendance/attendance-page.tsx,
  src/features/assessments/assessments-page.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-17 CBT exam builder options and one-at-a-time questions
- What changed: The exam form can link a test or exam to an assessment component, so a
  CBT score posts into the results for that component. Questions can now be entered one
  at a time (type, marks, text, options A-D, correct letters) in addition to CSV import
  or picking from the library. Added `POST /api/cbt/exams/:id/questions` to create one
  question in the exam's automatic subject bank and attach it, with shared option
  validation.
- Verified live: created an exam linked to an assessment type, added a 2-mark multiple
  choice question with 2 options, listed it, and an invalid single-option question was
  rejected with 400. The test exam, question and empty bank were cleaned up. Typecheck,
  lint, build and the e2e flows pass.
- Files touched: server/src/routes/cbt.ts, src/features/cbt/cbt-page.tsx,
  e2e/flows.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-16 Question library bulk import
- What changed: Moved the CSV question parsing into one shared `parseQuestionCsv`
  helper and added `POST /api/cbt/banks/:id/questions/import`, so a teacher can import
  questions into a library bank in one go as well as adding them one at a time. The
  question library panel now has a file/paste CSV import with the template link,
  row-level errors and a success message, above the existing single-question form.
- Verified live: imported 2 questions (multiple choice, true/false) into a test bank, a
  bad CSV returned 422, and a manual question could still be added afterwards. The test
  bank was deleted. Typecheck, lint, build and the e2e flows pass.
- Files touched: server/src/routes/cbt.ts, src/features/cbt/cbt-page.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-16 CBT bulk question import
- What changed: Added `GET /api/cbt/questions/import/template` and
  `POST /api/cbt/exams/:id/questions/import`. The import parses a CSV of questions
  (type, marks, options A-E, correct answer), validates every row, files the questions
  under an automatic per-subject bank and attaches them to the exam. Exam creation now
  allows an empty question list so an exam can be created first and filled by import.
  The CBT page is exam-first, with file or pasted CSV, row-level errors, a "make live
  now" option, and the question library labelled optional.
- Verified live: created an exam, imported 3 questions (multiple choice, true/false,
  short answer), a bad CSV returned 422, and a JSS1 A student saw the live exam in their
  portal. The test exam and bank were removed afterwards. Typecheck, lint, build and the
  e2e flows pass.
- Files touched: server/src/routes/cbt.ts, src/features/cbt/cbt-page.tsx,
  e2e/flows.spec.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-16 Vercel production deployment
- What changed: Created the Vercel project `school-os` (Vite preset) from the GitHub
  repo, set the production and preview environment variables (deployment mode, pooled and
  direct database URLs, auth secret, app/web URLs), and deployed `main`. Production URL:
  https://school-os-steel-one.vercel.app.
- Verified live: `/api/health` returns `{ ok: true, mode: "single" }`, `/api/config` shows
  Greenfield Academy, setup status is complete, the school admin can sign in, `/api/me`
  returns the school and 20 students through RLS, and a deep link like
  `/admin/students` serves the SPA.
- Files touched: PROJECT.md
- Approved by owner: yes

### 2026-12-16 Vercel deployment setup
- What changed: Added a server build (`server/tsconfig.build.json` and
  `npm --workspace server run build`), a Vercel Node function at `api/index.ts` that
  serves the Hono app, and `vercel.json` with the Vite static build, `/api` and
  `/webhooks` rewrites, SPA fallback and function duration. Documented the Vercel
  project, environment variables, migrations and webhook URLs in `docs/deployment.md`.
  Also ignored generated test output and pushed the first commit to
  github.com/PhrankleenTM/SchoolOS.
- Verified: the server build emits `server/dist`, imports cleanly and the compiled
  server answers `/api/health` with `{ ok: true, mode: single }`. Typecheck, lint and the
  unit tests pass.
- Files touched: server/tsconfig.build.json, server/package.json, api/index.ts,
  vercel.json, docs/deployment.md, .gitignore, PROJECT.md
- Approved by owner: yes

### 2026-12-15 CBT offline cache and shuffle
- What changed: Question and option order now honors the exam shuffle flags with a
  deterministic seeded shuffle per attempt, so a refresh keeps the same order. The
  shuffle moved to a tested helper. The exam room keeps unsaved answers in localStorage,
  shows an offline or pending-sync status message, flushes them when the connection
  returns or before submit, and clears the cache after a successful submit.
- Verified: 4 shuffle unit tests pass; typecheck, lint and build pass. The offline flow
  was not automated.
- Files touched: server/src/lib/shuffle.ts, server/src/lib/shuffle.test.ts,
  server/src/routes/cbt.ts, src/features/cbt/exam-room.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Guardian logins
- What changed: Added an endpoint that creates or links a parent login for a guardian
  from the student profile (one-time temporary password), and let school admins reset a
  parent password. Guardian cards in the student profile show whether a login is linked,
  with create and reset actions.
- Verified live: created a login for Amina Bello's guardian, signed in as the parent, and
  `/api/me/children` returned Amina. The test account was removed afterwards.
- Files touched: server/src/routes/students.ts, server/src/routes/users.ts,
  src/features/students/student-profile-page.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Portal e2e flows
- What changed: Added Playwright flows for the student profile tabs, the promotion
  preview, and the student portal attendance, results and fees pages. Raised the expect
  timeout for the remote database latency. All 7 e2e tests pass.
- Files touched: e2e/flows.spec.ts, playwright.config.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Parent views and portal role gate
- What changed: Added `GET /api/me/children` (a student sees themselves, a parent sees
  their linked children) and made the portal `me` endpoints for attendance, results and
  fees accept and authorize `?studentId=`. The portal shell now resolves the children,
  shows a child switcher for parents and passes the active child to every page through
  outlet context; home, attendance, results and fees all follow it. The portal nav gained
  Attendance and dropped the dead More link. Also closed a gap that parent logins would
  have exposed: students and parents are now limited to a portal allowlist inside
  `tenantDb`, so staff-only tenant endpoints return 403 for them. Verified live with a
  temporary parent linked to two students: children list, fees, attendance and results
  worked per child, another child's fees/results/report returned 403, and the parent got
  403 on students, staff, invoices, academics and dashboard. Student access still worked
  for attendance, fees, results and CBT, and was blocked from staff endpoints. The test
  parent was removed afterwards. Typecheck, lint, build and the 6 DB tests pass.
- Files touched: server/src/lib/portal.ts, server/src/middleware/tenant.ts,
  server/src/routes/me.ts, server/src/routes/fees.ts, server/src/routes/attendance.ts,
  server/src/routes/results.ts, src/lib/portal.ts, src/app/layouts/portal-shell.tsx,
  src/features/portal/portal-home.tsx, src/features/portal/attendance-page.tsx,
  src/features/portal/results-page.tsx, src/features/portal/fees-page.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Role-aware dashboards
- What changed: Added `GET /api/dashboard/teacher` (my assignments for the current term
  with score-entry progress, today's attendance per class, live exams) and
  `GET /api/dashboard/bursar` (term fee totals, status split, top debtors, recent
  payments). The dashboard route now renders a teacher or bursar view by role, and the
  staff navigation hides sections a role cannot use. Verified live: the teacher (ada)
  saw 2 assignments across 2 classes with today's attendance marked; a teacher calling
  the bursar endpoint got 403; the school admin got the bursar payload. Typecheck, lint,
  build and the 6 DB tests pass.
- Files touched: server/src/routes/dashboard.ts, src/features/dashboard/admin-dashboard.tsx,
  src/features/dashboard/teacher-dashboard.tsx,
  src/features/dashboard/bursar-dashboard.tsx, src/app/layouts/staff-shell.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Fee reports and debtor statements
- What changed: Added fee report endpoints for the collection summary (overall, by
  status and by class), the debtor list with per-student balances and totals, and a
  printable per-student debtor statement with invoice items, successful payments and
  receipt numbers. Added the Collection report and Debtors cards to the Fees page and a
  printable Debtor statement page at `/admin/fees/debtors/:studentId/statement`.
  Verified live: generated 10 invoices for JSS1 A, recorded a ₦50,000 partial payment
  (receipt RCP-2026-0001), and the summary (₦2,000,000 expected, ₦50,000 collected,
  ₦1,950,000 outstanding), debtor totals, status split and paid student's statement
  (payment plus receipt) were correct. The generated invoices, items, payments and
  receipts were cleaned up afterwards. Typecheck, lint, build and the 6 DB tests pass.
- Files touched: server/src/routes/fees.ts, src/features/fees/fees-page.tsx,
  src/features/fees/debtor-statement-page.tsx, src/app/router.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Term rollover and class promotion
- What changed: Added the promotion preview and apply endpoints. Preview lists active
  students with a suggested outcome (promote to the next class level, matching the arm
  first; graduate at the final level) and the admin can change each outcome or target
  class. Apply runs in one transaction: promote, repeat, graduate or withdraw (updates
  student and user status), optionally set the next current term and create that term's
  invoices through `ensureTermInvoice`, and write an audit log entry. Added the
  Promotion tab to Academics with a roster table, per-student outcome and target
  selectors, a term selector and an invoice option. Verified live: preview returned 20
  promote for JSS1 (no JSS2 classes exist yet), the default apply returned 422 with
  per-student target errors, and an explicit repeat-all apply returned 20 repeat. The
  test audit entry was removed afterwards. Typecheck, lint, build and the 6 DB tests
  pass.
- Files touched: server/src/routes/academics.ts, src/features/academics/academics-page.tsx,
  PROJECT.md
- Approved by owner: yes

### 2026-12-15 Student pipeline: registration to results
- What changed: Added `scores.source` (manual or cbt) so CBT submissions are marked and
  the assessment grid shows them read-only. Result computation now stores per-subject
  component detail (score, max, source, taken) plus CBT and paper totals, a missing
  count and an `incomplete` flag, with a `skipIncomplete` option. Publishing skips
  incomplete results unless `includeIncomplete` is set. Added the per-student statement
  endpoint (profile, guardians, term, fees and payments, attendance, assigned CBT exams
  with attempts, score sheet and result) and the tabbed student profile page linked from
  the Students list. Verified live: statement loaded for a JSS1 B student; compute on
  JSS1 B returned 10 computed and 10 incomplete, `skipIncomplete` returned 0 computed,
  publish skipped all 10 incomplete; the report breakdown had 3 components, all missing.
  Draft test results were cleaned up afterwards. Typecheck, lint, build and the 6 DB
  tests pass.
- Files touched: server/src/db/schema/academics.ts,
  server/db/migrations/0006_silky_union_jack.sql, server/src/routes/assessments.ts,
  server/src/routes/cbt.ts, server/src/routes/results.ts, server/src/routes/students.ts,
  src/features/assessments/assessments-page.tsx, src/features/results/results-page.tsx,
  src/features/results/report-card-page.tsx, src/features/students/students-page.tsx,
  src/features/students/student-profile-page.tsx, src/app/router.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Enrollment transaction
- What changed: Student enrollment now runs as one transaction that creates the user,
  student and credential account, links guardians (reusing an existing guardian by
  phone or email within the school), and optionally creates this term's invoice from the
  class level fee structure through a shared `ensureTermInvoice` helper. The Students
  form gained guardian fields and a create-invoice checkbox. Verified live: enrolled a
  student (GRE/2026/0021), guardian Ada Enroll linked, invoice INV-2026-0001 created for
  ₦200,000; test rows cleaned up. Typecheck, lint and the 6 DB tests pass.
- Files touched: server/src/lib/billing.ts, server/src/routes/students.ts,
  src/features/students/students-page.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Enforce fee withholding on publication
- What changed: Publishing results now checks the school policy. When
  withholdResultsForUnpaidFees is on, students with an outstanding invoice balance for
  that term are marked withheld and skipped, and the response reports published and
  withheld counts. Typecheck passes; not yet runtime tested.
- Files touched: server/src/routes/results.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Impersonation banner
- What changed: The staff shell now shows an "You are impersonating X" banner with a
  Stop impersonating action when the session has impersonatedBy set. Recorded that
  Paystack is deferred until launch.
- Files touched: src/app/layouts/staff-shell.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Tenant impersonation
- What changed: Enabled the Better Auth admin plugin with access-control roles for all
  seven roles, added the platform impersonation endpoint with an audit log entry, and an
  Impersonate button on the Platform page. Verified: impersonation returns a session,
  /api/me then resolves to the school admin (Ibrahim Sule), and the audit entry is written.
- Files touched: server/src/auth.ts, server/src/routes/platform.ts,
  src/features/platform/platform-page.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Phase 9 accessibility audit
- What changed: Added axe accessibility tests for the login page and the student portal.
  The portal flagged invalid heading order; CardTitle now renders h2 instead of h3. Both
  pages now pass with zero detectable violations.
- Files touched: e2e/a11y.spec.ts, src/components/ui/card.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Phase 9 Playwright flows
- What changed: Added Playwright with a chromium project and two smoke flows (staff
  login to the dashboard, student login to the portal). Both pass. Added the test:e2e
  script and type-checked the e2e config.
- Files touched: playwright.config.ts, e2e/smoke.spec.ts, package.json,
  tsconfig.node.json, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Phase 9 code splitting
- What changed: Made every feature page lazy loaded per route. The main bundle dropped
  from 438 kB to 321 kB with about 24 route chunks. Build and lint pass.
- Files touched: src/app/router.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Phase 9 hardening checks
- What changed: Ran the full verification suite (production build, lint, typecheck, 6
  tests all pass) and added a README with setup, scripts, demo logins and structure.
  Remaining: Playwright flows, code splitting and a browser accessibility audit.
- Files touched: README.md, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Phase 8 platform tools
- What changed: Added the super admin platform API (tenant list, stats, school creation
  with an admin and temp password, plan and status updates, feature flags) and the
  Platform page, shown only in SaaS mode for super admins. Verified: super admin reads and
  toggles features, a normal admin gets 403.
- Files touched: server/src/routes/platform.ts, server/src/middleware/tenant.ts,
  server/src/app.ts, src/features/platform/platform-page.tsx, src/app/router.tsx,
  src/app/layouts/staff-shell.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Phase 7 dashboards and communication
- What changed: Added the dashboard summary API and wired the admin dashboard (stats,
  live exams, notifications, recent activity), announcements with notification fan-out
  and a student/parent feed, notification read APIs, and the settings page for profile,
  branding and policies. Verified live: summary, announcement create/list, notification
  read, settings patch and the student feed.
- Files touched: server/src/routes/dashboard.ts, announcements.ts, notifications.ts,
  settings.ts, server/src/app.ts, src/features/dashboard/admin-dashboard.tsx,
  src/features/announcements/announcements-page.tsx,
  src/features/settings/settings-page.tsx, src/features/portal/portal-home.tsx,
  src/app/router.tsx, src/app/layouts/staff-shell.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Phase 6 CBT flow
- What changed: Added exam_questions (migration 0004), the exam builder API and UI
  (create exam with classes and questions, go live or close, analytics), the student
  exam room (server timer, question navigator, flagging, autosave, submit), auto marking
  for objective questions, and score posting to the linked assessment component.
  Verified end to end: exam created and made live, student saw it, started an attempt,
  autosaved 2 answers, submitted with 2 of 3 marks, analytics showed 1 attempt and 9
  not taken.
- Files touched: server/src/db/schema/cbt.ts, server/db/migrations/0004_*,
  server/src/routes/cbt.ts, src/features/cbt/cbt-page.tsx,
  src/features/cbt/exam-room.tsx, src/features/portal/portal-home.tsx,
  src/app/layouts/exam-shell.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Phase 6 question bank
- What changed: Added the CBT authoring API (banks, questions, typed options with
  validation) and the admin CBT page with bank creation and selection, question form,
  option editor and question list. Verified live: bank and question created, options
  returned, invalid question rejected, deletes work.
- Files touched: server/src/routes/cbt.ts, server/src/app.ts,
  src/features/cbt/cbt-page.tsx, src/app/router.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Phase 5 payments
- What changed: Added the generic signed webhook route with idempotent event storage and
  the shared applyPaymentResult (invoice balance, receipt, audit, no double credit),
  checkout initialization, provider settings, the portal fee view, and a committed test
  for the apply logic. Verified: providers list, setting a default provider, student fee
  summary, and 6 passing tests.
- Files touched: server/src/app.ts, server/src/routes/fees.ts,
  server/src/payments/apply.ts, server/src/payments/apply.test.ts,
  server/src/payments/types.ts, server/src/payments/paystack.ts,
  src/features/fees/fees-page.tsx, src/features/portal/fees-page.tsx,
  src/app/router.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Phase 5 fees core
- What changed: Added the fees API (structures and items, invoice generation, invoice
  list and detail, manual payments with receipt and balance update, summary), the
  provider interface and registry with a working Paystack adapter and Monnify and
  Flutterwave stubs, the provider guide, and the Fees admin page. Verified live: 10
  invoices generated (₦650,000 expected), partial then full payment, receipt issued,
  overpayment rejected.
- Files touched: server/src/routes/fees.ts, server/src/payments/*,
  server/src/app.ts, server/src/env.ts, src/features/fees/fees-page.tsx,
  src/app/router.tsx, docs/adding-a-payment-provider.md, .env.example, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Phase 4 results and report cards
- What changed: Added result computation (subject totals, grades from the WAEC scale,
  subject and overall positions), the results list, remark editing, publishing, the
  student's published results, and the printable report card with attendance. Added the
  Results admin page, portal results list and shared report card page. Verified live:
  10 results computed, published, student sees their own report, another student's
  report returns 403.
- Files touched: server/src/routes/results.ts, server/src/db/schema/academics.ts,
  server/src/app.ts, src/features/results/results-page.tsx,
  src/features/results/report-card-page.tsx, src/features/portal/results-page.tsx,
  src/app/router.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Phase 4 score entry
- What changed: Added assessment type config and the score entry API (grid, bulk save
  with max score and lock checks, lock and unlock with role rules), plus the Assessments
  page with class, subject and term filters, keyboard navigable grid, progress count and
  lock controls. Verified live: 6 scores saved, over-max rejected (422), lock blocked
  further saves (422), unlock works.
- Files touched: server/src/routes/assessments.ts, server/src/app.ts,
  src/features/assessments/assessments-page.tsx, src/app/router.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Phase 3 attendance reports
- What changed: Added the school absentee list and the logged-in student's attendance
  view (rate, totals, recent days) with a portal page and home link. Verified live:
  student attendance returns 200 and the absentee list returns 200.
- Files touched: server/src/routes/attendance.ts,
  src/features/attendance/attendance-page.tsx, src/features/portal/attendance-page.tsx,
  src/features/portal/portal-home.tsx, src/app/router.tsx, src/app/layouts/exam-shell.tsx,
  PROJECT.md
- Approved by owner: yes

### 2026-12-15 Phase 3 attendance core
- What changed: Added the attendance API (roster, bulk save, class summary, today rate,
  CSV export, per-student summary), the attendance marking page with P/A/L/E toggles,
  mark all present, progress counts and export, and wired today's rate into the admin
  dashboard. Verified live: saved 10 records (8 present, 1 late, 1 absent), 90% rate,
  CSV export and student summary.
- Files touched: server/src/routes/attendance.ts, server/src/app.ts,
  src/features/attendance/attendance-page.tsx, src/features/dashboard/admin-dashboard.tsx,
  src/app/router.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Phase 2 piece 5 printable slips
- What changed: Added a printable student ID slip page with a class filter and print
  button, a link from the Students page, and print styles that hide the shell chrome.
- Files touched: src/features/students/slips-page.tsx,
  src/features/students/students-page.tsx, src/app/router.tsx,
  src/app/layouts/staff-shell.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Phase 2 piece 4 CSV import
- What changed: Added a CSV template endpoint and a student import endpoint with row
  level validation (all or nothing), class name matching, duplicate reg number checks
  and one-time credentials in the response. Added the import panel to the Students page
  with file picker, paste area, error list and credential table. Verified: template
  download, 422 on an unknown class, 2 students imported, search finds them.
- Files touched: server/src/routes/students.ts, src/features/students/students-page.tsx,
  src/lib/api.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Phase 2 piece 3 students and staff
- What changed: Added the students and staff APIs (paginated list with search and
  filters, create with auto reg number and one-time temp password, update, soft delete)
  and the Students and Staff management pages with forms and pagination. Verified
  against the live API: list 10 of 20, search, create/update/delete for both.
- Files touched: server/src/routes/students.ts, server/src/routes/staff.ts,
  server/src/app.ts, src/features/students/students-page.tsx,
  src/features/staff/staff-page.tsx, src/lib/use-debounced.ts, src/app/router.tsx,
  PROJECT.md
- Approved by owner: yes

### 2026-12-15 Phase 2 piece 2 academics management
- What changed: Added tenant middleware and role guards, the academics API (sessions,
  terms, class levels, classes, subjects with current-term/session switching), and the
  Academics page with three tabs. Verified against the live API: 401 without a session,
  reads return seeded rows, and a subject create/delete round trip works.
- Files touched: server/src/middleware/tenant.ts, server/src/routes/academics.ts,
  server/src/app.ts, server/src/types.ts, src/features/academics/academics-page.tsx,
  src/app/router.tsx, src/app/layouts/staff-shell.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Phase 2 piece 1 setup wizard
- What changed: Added the setup module (Zod schema, transactional school creation with
  session, terms, classes, subjects, WAEC grading, assessment types and admin account),
  the setup status and submit routes, a resumable 4-step wizard UI, and a rollback test.
  All 5 tests pass.
- Files touched: server/src/modules/setup.ts, server/src/modules/setup.test.ts,
  server/src/routes/setup.ts, server/src/app.ts, src/features/setup/setup-wizard.tsx,
  src/features/setup/use-setup.ts, src/app/router.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Step 7 verification
- What changed: Production build passes; all design token color pairs pass WCAG AA;
  added skip links to the staff and portal shells; added a committed RLS isolation test
  suite (4 passing tests); wrote permissions, ERD, deployment and SaaS-vs-single docs.
- Files touched: src/app/layouts/staff-shell.tsx, src/app/layouts/portal-shell.tsx,
  server/src/db/rls.test.ts, docs/permissions.md, docs/erd.md, docs/deployment.md,
  docs/saas-vs-single.md, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Step 6 app shells
- What changed: Added the login page, session and config hooks, auth and role guards,
  the staff, portal and exam shells, and placeholder module pages. Lint and typecheck pass.
- Files touched: src/app/router.tsx, src/app/guards.tsx, src/app/layouts/*,
  src/features/auth/login.tsx, src/features/dashboard/admin-dashboard.tsx,
  src/features/portal/portal-home.tsx, src/features/cbt/exam-room.tsx,
  src/components/placeholder-page.tsx, src/lib/api.ts, src/lib/session.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Step 5 auth flows
- What changed: Added the username plugin (reg number as student username), a login
  endpoint with lockout and audit logging, change password, and student password reset
  by admin or teacher. Seeded demo credentials. Verified student and staff login,
  lockout after 5 failures, reset, login with the temp password, and change password.
- Files touched: server/src/auth.ts, server/src/routes/account.ts,
  server/src/routes/users.ts, server/src/app.ts, server/src/db/schema/auth.ts,
  server/src/db/seed.ts, server/db/migrations/0003_*, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Step 4 API core and auth
- What changed: Added the Hono app factory, Better Auth with the Drizzle adapter,
  argon2id hashing, uuid ids and additional user fields, per-request school resolution,
  the RLS transaction wrapper, and routes for config, auth and me. Verified sign up,
  sign in, session cookie, and tenant-scoped queries end to end.
- Files touched: server/src/app.ts, auth.ts, request-context.ts, types.ts,
  middleware/school.ts, middleware/session.ts, routes/config.ts, routes/auth.ts,
  routes/me.ts, lib/tenant.ts, index.ts, env.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-15 Step 3 database
- What changed: Added the Drizzle schema (43 tables), generated and applied migrations,
  added RLS policies and the non-bypass app role, seeded the demo school, and verified
  RLS isolation (other tenant sees 0 rows). Also ran the production build once.
- Files touched: server/src/db/schema/*, server/src/db/client.ts, server/src/db/seed.ts,
  server/drizzle.config.ts, server/db/migrations/*, server/package.json,
  server/tsconfig.json, PROJECT.md
- Approved by owner: yes

### 2026-12-14 Step 2 design tokens
- What changed: Added light and dark design tokens as CSS variables mapped into the
  Tailwind theme (colors, fonts, radius, shadows), plus base components: Button,
  Input, Card and Table. Lint and typecheck pass.
- Files touched: src/index.css, src/lib/cn.ts, src/components/ui/button.tsx,
  src/components/ui/input.tsx, src/components/ui/card.tsx,
  src/components/ui/table.tsx, PROJECT.md
- Approved by owner: yes

### 2026-12-14 Step 1 scaffold
- What changed: Initialized git, npm workspaces, Vite React app, Hono server with a
  health route, Zod env validation, deployment mode helpers, ESLint/Prettier, and
  installed the Phase 1 dependencies. Lint, typecheck and the health endpoint pass.
- Files touched: package.json, tsconfig.json, tsconfig.node.json, vite.config.ts,
  index.html, eslint.config.js, .prettierrc, .gitignore, .env.example, .env,
  src/main.tsx, src/app/providers.tsx, src/app/router.tsx, src/index.css,
  src/vite-env.d.ts, server/package.json, server/tsconfig.json, server/src/index.ts,
  server/src/env.ts, server/src/config.ts, PROJECT.md
- Approved by owner: yes

### 2026-12-14 Neon project
- What changed: Created the Neon project SchoolOS (quiet-night-90085914) in
  aws-eu-west-2 and retrieved the connection string.
- Files touched: PROJECT.md
- Approved by owner: yes

### 2026-12-14 Design system
- What changed: Generated the SchoolOS design system with ui-ux-pro-max and wrote it
  to docs/design-system.md and design-system/schoolos/MASTER.md.
- Files touched: docs/design-system.md, design-system/schoolos/MASTER.md, PROJECT.md
- Approved by owner: yes

### 2026-12-14 Project initialized
- What changed: Created PROJECT.md from the AGENT-CONFIG template.
- Files touched: PROJECT.md
- Approved by owner: yes (creating PROJECT.md is allowed without approval)

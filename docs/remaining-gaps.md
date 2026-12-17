# Remaining gaps and plan

This is the complete list of what is not finished, why, and how each item would be
done. Nothing here is hidden: if it is not done, it is on this page.

Legend: **Blocked** needs an external account or credential · **Design** needs a
product decision · **Open** can be built now · **Fixed** done in this round ·
**By design** intentional.

## Tested end to end (automated)

- Every staff route (17 pages) and every student portal route (5 pages) loads with its
  heading: `e2e/pages.spec.ts`.
- Interaction flows: student profile tabs (fees, attendance, tests, results, documents,
  support), promotion preview, class-subject mapping, CBT CSV import UI, staff profile,
  student edit, admissions, timetable, assignments, communications, operations,
  analytics, and the student portal: `e2e/flows.spec.ts`.
- Sign-in for staff and student: `e2e/smoke.spec.ts`.
- Accessibility on the login page and the student portal: `e2e/a11y.spec.ts`.
- Unit/integration: RLS isolation, setup transaction, payment apply, shuffle, school
  date, natural sort.

## Not automated (and why)

| Flow | Why | What it needs |
|---|---|---|
| Paystack checkout + webhook | Blocked | Live/test Paystack keys |
| SMS and email delivery | Blocked | Termii and SendGrid keys |
| Google/Microsoft SSO callback | Blocked | OAuth client id and secret |
| File uploads | Blocked | Object storage (R2/S3) |
| Parent portal | Blocked | A seeded parent login (accounts are created by staff) |
| Exam-room offline/sync | Open | A Playwright test that starts an attempt, goes offline, answers, reconnects |
| Full CRUD on every module | Open | Mutating e2e with cleanup; the API was exercised manually each round |

## Blocked on credentials or external accounts

- **Paystack checkout and webhooks.** Code and webhook verification are in place. Plan:
  set `PAYSTACK_SECRET_KEY`, run a test-mode payment, verify the webhook updates the
  invoice and receipt.
- **SSO with Google/Microsoft.** Wired through Better Auth and hidden until configured.
  Plan: add credentials, register the callback URLs, test one round trip per provider.
- **SMS/email delivery.** Providers are implemented; without keys messages are logged as
  queued. Plan: add `TERMII_API_KEY` and/or `SENDGRID_API_KEY` + `MAIL_FROM`.
- **Push notifications.** Plan: add a push provider (web push or Expo/Firebase) and a
  device token table.
- **File uploads** (assignment submissions, student documents, student photo). Vercel's
  filesystem is read-only, so this needs object storage. Plan: add a `StorageProvider`
  interface (R2/S3), presigned upload endpoint, then store the returned URL in the tables
  that already have a URL column.

## Needs a design decision

- **Super admin school context.** A super admin has no school, so tenant routes are
  closed to them. Plan: an explicit "viewing school" context (cookie or header) that the
  platform page sets, and an impersonation entry point (already exists).
- **Result approval flow.** Currently compute then publish. Plan: a review state per
  result (draft -> submitted -> reviewed -> published) with a per-result approve action.
- **SaaS setup and mode switching.** Setup runs in single mode only. Plan: operator
  tenant creation (the platform API already creates schools) plus documented startup
  checks that refuse an invalid mode/DB combination.
- **Better Auth session rows have a null `school_id`.** Auth must resolve identity before
  a tenant exists. Plan: backfill `school_id` after sign-in or accept and document it.
- **Role-specific dashboards.** Roles are in place, but principal, vice principal, dean,
  registrar and support roles share the school dashboard. Plan: dedicated views for the
  principal (school KPIs), dean (academic performance), registrar (admissions), finance
  (collection) and support (case load).

## Open: can be built now

- **Enforce the remaining feature flags** (`fees`, `parent_portal`, `report_cards`,
  `sms_notifications`, `custom_branding`). Plan: `requireFeature` on the fees, results
  report, portal and communication routes, plus matching menu filtering.
- **Server-side fee CSV exports.** The browser export works; plan is an `/export`
  endpoint for the collection and debtor reports (the attendance export is the pattern).
- **Recalculate discounts on an existing invoice.** Plan: an admin "reapply discounts"
  action for unpaid invoices only, recomputing total/balance from items.
- **Timetable in the portal.** Plan: `GET /api/timetable/me` (child-aware) plus a portal
  page, reusing the staff timetable grid read-only.
- **Operations in the portal.** Plan: read-only `/me` endpoints for a child's library
  loans, transport route, hostel bed, then portal cards.
- **Support in the portal.** Sensitive; plan: parents see a summary (behaviour points,
  open plan accommodations), not raw counselling notes.
- **Make-up entry from the student profile.** Plan: link the incomplete result to the
  Assessments page with class, subject and term prefilled from search params.
- **Attendance edit window.** Plan: a school setting (for example 7 days) enforced on
  save; the future-date guard is already in.
- **Automatic library fines.** Plan: a daily rate setting, computed on return (and shown
  as overdue while out).
- **Public application form.** Plan: an unauthenticated form endpoint that creates an
  application, plus a review queue on the Admissions page.
- **CBT result release controls.** Plan: per-exam release toggles and a student results
  view that respects them.
- **Printed slips.** Add the note that passwords are shown only at creation.
- **Demo seed.** Add JSS2/JSS3 classes, a principal, a bursar and a parent login so every
  role and the parent portal can be demoed and tested.
- **Setup wizard fee items.** Plan: an optional fee item step that writes fee structures.

## By design

- Support records are staff-only (counselling notes are sensitive).
- The staff student profile and the portal pages are separate: staff get the full
  statement, students and parents get a simplified portal.

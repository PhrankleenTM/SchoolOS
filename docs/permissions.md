# Permissions

Roles live on `users.role`: `super_admin`, `school_admin`, `bursar`, `exam_officer`,
`teacher`, `student`, `parent`. A staff user may hold multiple roles over time; the MVP
stores one active role per user.

| Capability | Allowed roles |
|---|---|
| Manage platform tenants, plans, impersonate | super_admin |
| School settings, branding, feature flags | school_admin |
| Create and edit students, classes, staff | school_admin |
| Attendance marking | teacher, school_admin |
| Attendance reports | teacher, school_admin, bursar |
| Enter CA scores | teacher (assigned subjects only) |
| Lock and unlock scores | teacher (lock), exam_officer, school_admin (unlock) |
| Review results | exam_officer |
| Publish results | school_admin |
| Fee structures and invoices | bursar, school_admin |
| Record manual payments | bursar |
| View own fee balance and receipts | student, parent |
| Create and manage CBT exams | teacher, exam_officer |
| Take a CBT exam | student |
| Announcements | school_admin, teacher |
| View own results | student, parent (published only) |
| Reset a student password | teacher, school_admin |

Enforcement happens in two places:
1. Route guards in the API (`withTenant` plus role checks).
2. Postgres RLS: every request runs in a transaction with `app.school_id`, `app.user_id`
   and `app.role` set from the verified session. Cross-tenant rows are invisible.

# Roles and access

Each staff role has its own login and its own menu. The menu is filtered in the web app
and the API enforces the same groups (`server/src/lib/roles.ts` for the API,
`src/lib/roles.ts` and `src/app/layouts/staff-shell.tsx` for the menu).

## Demo logins

Run `npm --workspace server run db:seed-roles` once to create them. The password for all
of them is `Staff@123`.

| Role | Login |
|---|---|
| Principal | `demo.principal@greenfield.test` |
| Vice principal | `demo.vice_principal@greenfield.test` |
| Dean of studies | `demo.dean_of_studies@greenfield.test` |
| Registrar | `demo.registrar@greenfield.test` |
| Bursar | `demo.bursar@greenfield.test` |
| Accountant | `demo.accountant@greenfield.test` |
| Exam officer | `demo.exam_officer@greenfield.test` |
| Librarian | `demo.librarian@greenfield.test` |
| Counselor | `demo.counselor@greenfield.test` |
| Nurse | `demo.nurse@greenfield.test` |

The existing seed accounts are `principal@greenfield.test` (school admin),
`ada@greenfield.test`, `tunde@greenfield.test` and `grace@greenfield.test` (teachers),
and `GRE/2026/0001` / `Student@123` for a student.

## What each role sees

Everyone gets the dashboard and announcements. Beyond that:

| Role | Extra workspace |
|---|---|
| School admin | Everything, plus Platform in SaaS mode |
| Principal / Vice principal | Analytics, People, Academics, Finance, Operations, Settings |
| Dean of studies | Analytics, People, Academics, Assessments, Results, CBT |
| Registrar | People, Admissions, Academics, Assessments, Results |
| Exam officer | People, Academics, Assessments, Results, CBT |
| Teacher | People, Attendance, Assessments, Assignments, Results, CBT |
| Bursar / Accountant | People, Fees |
| Librarian | Operations |
| Counselor / Nurse | People (open a student profile to record support) |

## Form teachers and subject teachers

- A **subject teacher** is assigned per class, subject and term on the staff profile's
  Teaching tab. They teach and score that subject.
- A **form teacher** (class teacher) is set per class in Academics -> Classes. They own
  attendance and student affairs for that class.
- **Who does what:** the dean of studies proposes subject-teacher assignments. They stay
  `pending` until the principal (or a school admin) approves or rejects them, and only
  approved assignments give the teacher access. The principal or school admin can also
  assign directly. Only the principal (or school admin) can set a form teacher.
- A person can be both, in the same class or different ones. Form-teacher status does
  not grant subject-score entry, and subject teaching does not grant attendance writes.
- Any teacher assigned to the class can read it, but only the form teacher (or academic
  leadership) can mark attendance.

## Adding staff and assigning classes

1. **Staff → Add staff**: enter name, email, role, designation, employee number and
   date hired. A temporary password is shown once; the staff member changes it on first
   sign-in.
2. **Open the staff member** by clicking their name, then the **Teaching** tab.
3. Pick a **class**, **subject** and **term**, then **Assign**. Remove one with the trash
   icon.

Assignments decide which classes a teacher can work with. Their student list, student
profiles, attendance registers, assessment grid, assignments and CBT exam creation are
limited to those classes (plus any class where they are the class teacher). A teacher
with no assignment sees no students.

## Notes

- An account can hold several roles. `users.role` is the **primary** role (it
  decides the home dashboard) and `user_roles` holds the additional ones. Add or
  remove roles on the staff profile's Overview tab (school admin, principal, vice
  principal or super admin). Menus and API access follow every role, so a teacher
  who is also an accountant sees both workspaces. Changes apply on the next
  sign-in.

- `Operations` is one page with Library, Transport, Hostel and Inventory tabs. A
  librarian can write library records; transport, hostel and inventory writes are
  limited to leadership roles.
- Support records are written from the student profile's Support tab. Behaviour is
  open to teachers and counsellors, health to nurses, and counselling/plans to
  counsellors and the dean.
- CBT management (the exam list, analytics, releasing results and adding questions) is
  open to all teaching staff on purpose for now, so a teacher covering another class's
  exam can work. A per-exam invigilator grant is the planned tighter option. Creating an
  exam is still limited to the teacher's own class levels, and students only see exams
  for their class.
- Roles are assigned in Staff -> Add staff or Edit staff. Changing a role takes effect
  on the next sign-in (the session caches the role).
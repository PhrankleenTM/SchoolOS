# Competitor gap analysis

> Note: live web research was not available in the environment this was written in
> (`websearch` returned HTTP 402). The product strengths below come from working
> knowledge of these systems and should be re-checked against current vendor pages
> before a pricing or roadmap decision.

## The 15 systems compared

| # | System | Market | What it is known for |
|---|--------|--------|----------------------|
| 1 | PowerSchool SIS | US / global | Deep SIS: scheduling, gradebook, attendance, state reporting, portals |
| 2 | Infinite Campus | US | SIS + LMS, behaviour, fees, food service, messaging, special education |
| 3 | Skyward | US | SIS plus full ERP (finance, HR, payroll), family access |
| 4 | Blackbaud | US / private | Admissions, SIS, LMS, tuition management, fundraising |
| 5 | Veracross | US / private K-12 | SIS, LMS, admissions, billing, advancement in one |
| 6 | Alma | US | Clean SIS, gradebook, attendance, communication, billing |
| 7 | Arbor | UK | MIS: attendance, behaviour, assessments, parent portal, finance, HR |
| 8 | SIMS (ESS) | UK | Long-standing MIS: attendance, assessment, timetabling, reporting |
| 9 | Bromcom | UK | Cloud MIS, behaviour, assessment, finance, parent app |
| 10 | iSAMS | UK / international | Independent schools: SIS, gradebook, reports, admissions, billing |
| 11 | Fedena | India / Africa | All-in-one ERP: admissions, fees, exams, HR, library, hostel, transport |
| 12 | OpenEMIS | Global / public | Open education management for ministries and school networks |
| 13 | openSIS | Global / open source | SIS, scheduling, grades, attendance, parent portal |
| 14 | Edves | Nigeria | School operations, parents, learning, reports, fees |
| 15 | SchoolTry | Nigeria | Fees, results, communication, admissions, parent engagement |

Adjacent tools people compare with: Moodle, Google Classroom and Canvas (LMS only).

## Where SchoolOS stands

Already strong (competitive with the leaders):

- Multi-tenant Postgres with row-level security, SaaS or single deployment.
- Student, staff, guardian and user records; enrollment transaction with guardian
  links and term invoices.
- Attendance, continuous assessment, CBT exams with auto-marking, results and
  printable report cards, fees/invoices/payments/receipts, debtor statements.
- Student profile statement and portal for students and parents.

## Gaps, by area

### Academic
- Timetabling (the `timetable_slots` table exists, but no UI or conflict checks).
- Lesson plans, schemes of work, homework and assignment submission.
- LMS: materials, videos, discussion, quizzes beyond CBT.
- Transcripts, cumulative GPA, certificate generation.

### Admissions and student records
- Application/intake funnel, offers, waiting list, document upload.
- Student photo/ID card, documents, medical/immunization records.
- Transfer-in/out, alumni, graduation records.

### People and HR
- Staff leave, appraisals, contracts, payroll.
- Departments/heads of department.
- Visitor management, ID badges.

### Finance
- Fee discounts/waivers/scholarships (the `discounts` table exists, no UI).
- Payment plans, fines, refunds, expense tracking, budgeting, payroll.
- CSV/Excel export of reports.

### Communication and engagement
- SMS, email and push delivery (only in-app notifications now).
- Message templates, bulk messaging, direct parent–teacher chat.
- Parent–teacher conference booking, consent forms, surveys.

### Operations
- Library (catalogue, loans, fines).
- Transport (routes, vehicles, stops, allocation).
- Hostel/boarding (rooms, beds, allocation).
- Inventory/assets, cafeteria/meal plans, room booking.
- Health office (clinic visits, medication).

### Student support
- Behaviour/discipline log, merit/demerit, detentions.
- Counselling, career guidance, special-needs plans.
- Safeguarding incident records.

### Platform and reporting
- Analytics dashboards for leadership; ministry/WAEC/NECO exports.
- Feature-flag enforcement, SSO, backups/restore, audit viewer.
- Mobile apps, offline-first, multi-language.

## Roadmap suggested by the gaps

1. **Roles and permissions** (this change): every school role drives the menu and API.
2. **Timetable + assignments/LMS**: the biggest academic gaps.
3. **Communication**: SMS/email/push, templates, bulk send.
4. **Admissions funnel + documents/photos**.
5. **Finance depth**: discounts, exports, expenses.
6. **Operations**: library, transport, hostel, inventory.
7. **Support**: behaviour, health, counselling, special needs.
8. **Platform**: analytics, exports, SSO, feature-flag enforcement.

Each item should be its own vertical slice with schema, API, UI and tests.

## Progress

Implemented since this analysis: role-based permissions, timetable and assignments,
communication (in-app/SMS/email), admissions and student documents, finance depth
(discounts, expenses, exports), operations (library, transport, hostel, inventory),
student support, analytics, result exports and enforced feature flags.
Still open: SSO, a public application form, file uploads, parent/student operational
views and automatic library fines.

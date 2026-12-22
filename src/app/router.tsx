import { Suspense } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { LoginPage } from '../features/auth/login';
import { useSetupStatus } from '../features/setup/use-setup';
import { homeForRole, STAFF_ROLES, useSession } from '../lib/session';
import { ROLE_GROUPS } from '../lib/roles';
import { lazyWithRetry } from '../lib/lazy-with-retry';
import { ErrorBoundary } from '../components/error-boundary';
import { LoadingScreen, RequireAuth } from './guards';
import { ExamShell } from './layouts/exam-shell';
import { PortalShell } from './layouts/portal-shell';
import { StaffShell } from './layouts/staff-shell';

const SetupWizard = lazyWithRetry(() =>
  import('../features/setup/setup-wizard').then((m) => ({ default: m.SetupWizard })),
);
const AdminDashboard = lazyWithRetry(() =>
  import('../features/dashboard/admin-dashboard').then((m) => ({ default: m.AdminDashboard })),
);
const AnalyticsPage = lazyWithRetry(() =>
  import('../features/analytics/analytics-page').then((m) => ({
    default: m.AnalyticsPage,
  })),
);
const AcademicsPage = lazyWithRetry(() =>
  import('../features/academics/academics-page').then((m) => ({ default: m.AcademicsPage })),
);
const AdmissionsPage = lazyWithRetry(() =>
  import('../features/admissions/admissions-page').then((m) => ({
    default: m.AdmissionsPage,
  })),
);
const ApplyPage = lazyWithRetry(() =>
  import('../features/admissions/apply-page').then((m) => ({ default: m.ApplyPage })),
);
const ChangePasswordPage = lazyWithRetry(() =>
  import('../features/account/change-password-page').then((m) => ({
    default: m.ChangePasswordPage,
  })),
);
const AnnouncementsPage = lazyWithRetry(() =>
  import('../features/announcements/announcements-page').then((m) => ({
    default: m.AnnouncementsPage,
  })),
);
const StudentsPage = lazyWithRetry(() =>
  import('../features/students/students-page').then((m) => ({ default: m.StudentsPage })),
);
const StudentSlipsPage = lazyWithRetry(() =>
  import('../features/students/slips-page').then((m) => ({ default: m.StudentSlipsPage })),
);
const StudentProfilePage = lazyWithRetry(() =>
  import('../features/students/student-profile-page').then((m) => ({
    default: m.StudentProfilePage,
  })),
);
const StudentIdCardPage = lazyWithRetry(() =>
  import('../features/students/student-id-card-page').then((m) => ({
    default: m.StudentIdCardPage,
  })),
);
const AlumniPage = lazyWithRetry(() =>
  import('../features/students/alumni-page').then((m) => ({ default: m.AlumniPage })),
);
const StaffPage = lazyWithRetry(() =>
  import('../features/staff/staff-page').then((m) => ({ default: m.StaffPage })),
);
const StaffProfilePage = lazyWithRetry(() =>
  import('../features/staff/staff-profile-page').then((m) => ({
    default: m.StaffProfilePage,
  })),
);
const LeavePage = lazyWithRetry(() =>
  import('../features/staff/leave-page').then((m) => ({ default: m.LeavePage })),
);
const PayrollPage = lazyWithRetry(() =>
  import('../features/staff/payroll-page').then((m) => ({ default: m.PayrollPage })),
);
const AppraisalsPage = lazyWithRetry(() =>
  import('../features/staff/appraisals-page').then((m) => ({
    default: m.AppraisalsPage,
  })),
);
const AttendancePage = lazyWithRetry(() =>
  import('../features/attendance/attendance-page').then((m) => ({ default: m.AttendancePage })),
);
const AssessmentsPage = lazyWithRetry(() =>
  import('../features/assessments/assessments-page').then((m) => ({
    default: m.AssessmentsPage,
  })),
);
const AssignmentsPage = lazyWithRetry(() =>
  import('../features/assignments/assignments-page').then((m) => ({
    default: m.AssignmentsPage,
  })),
);
const ResultsPage = lazyWithRetry(() =>
  import('../features/results/results-page').then((m) => ({ default: m.ResultsPage })),
);
const ReportCardPage = lazyWithRetry(() =>
  import('../features/results/report-card-page').then((m) => ({ default: m.ReportCardPage })),
);
const TranscriptPage = lazyWithRetry(() =>
  import('../features/results/transcript-page').then((m) => ({ default: m.TranscriptPage })),
);
const FeesPage = lazyWithRetry(() =>
  import('../features/fees/fees-page').then((m) => ({ default: m.FeesPage })),
);
const LedgerPage = lazyWithRetry(() =>
  import('../features/fees/ledger-page').then((m) => ({ default: m.LedgerPage })),
);
const BankPage = lazyWithRetry(() =>
  import('../features/fees/bank-page').then((m) => ({ default: m.BankPage })),
);
const DebtorStatementPage = lazyWithRetry(() =>
  import('../features/fees/debtor-statement-page').then((m) => ({
    default: m.DebtorStatementPage,
  })),
);
const CbtPage = lazyWithRetry(() =>
  import('../features/cbt/cbt-page').then((m) => ({ default: m.CbtPage })),
);
const ExamRoom = lazyWithRetry(() =>
  import('../features/cbt/exam-room').then((m) => ({ default: m.ExamRoom })),
);
const SettingsPage = lazyWithRetry(() =>
  import('../features/settings/settings-page').then((m) => ({ default: m.SettingsPage })),
);
const AuditLogPage = lazyWithRetry(() =>
  import('../features/settings/audit-log-page').then((m) => ({ default: m.AuditLogPage })),
);
const ExportPage = lazyWithRetry(() =>
  import('../features/settings/export-page').then((m) => ({ default: m.ExportPage })),
);
const CommunicationsPage = lazyWithRetry(() =>
  import('../features/communications/communications-page').then((m) => ({
    default: m.CommunicationsPage,
  })),
);
const ConsentPage = lazyWithRetry(() =>
  import('../features/communications/consent-page').then((m) => ({
    default: m.ConsentPage,
  })),
);
const SurveysPage = lazyWithRetry(() =>
  import('../features/communications/surveys-page').then((m) => ({
    default: m.SurveysPage,
  })),
);
const ConferencesPage = lazyWithRetry(() =>
  import('../features/communications/conferences-page').then((m) => ({
    default: m.ConferencesPage,
  })),
);
const OperationsPage = lazyWithRetry(() =>
  import('../features/operations/operations-page').then((m) => ({
    default: m.OperationsPage,
  })),
);
const PlatformPage = lazyWithRetry(() =>
  import('../features/platform/platform-page').then((m) => ({ default: m.PlatformPage })),
);
const PortalHome = lazyWithRetry(() =>
  import('../features/portal/portal-home').then((m) => ({ default: m.PortalHome })),
);
const PortalAttendancePage = lazyWithRetry(() =>
  import('../features/portal/attendance-page').then((m) => ({
    default: m.PortalAttendancePage,
  })),
);
const PortalResultsPage = lazyWithRetry(() =>
  import('../features/portal/results-page').then((m) => ({ default: m.PortalResultsPage })),
);
const PortalFeesPage = lazyWithRetry(() =>
  import('../features/portal/fees-page').then((m) => ({ default: m.PortalFeesPage })),
);
const PortalAssignmentsPage = lazyWithRetry(() =>
  import('../features/portal/assignments-page').then((m) => ({
    default: m.PortalAssignmentsPage,
  })),
);
const PortalTimetablePage = lazyWithRetry(() =>
  import('../features/portal/timetable-page').then((m) => ({
    default: m.PortalTimetablePage,
  })),
);
const PortalServicesPage = lazyWithRetry(() =>
  import('../features/portal/services-page').then((m) => ({
    default: m.PortalServicesPage,
  })),
);
const PortalWellbeingPage = lazyWithRetry(() =>
  import('../features/portal/wellbeing-page').then((m) => ({
    default: m.PortalWellbeingPage,
  })),
);
const PortalConsentPage = lazyWithRetry(() =>
  import('../features/portal/consent-page').then((m) => ({
    default: m.PortalConsentPage,
  })),
);
const PortalSurveysPage = lazyWithRetry(() =>
  import('../features/portal/surveys-page').then((m) => ({
    default: m.PortalSurveysPage,
  })),
);
const PortalConferencesPage = lazyWithRetry(() =>
  import('../features/portal/conferences-page').then((m) => ({
    default: m.PortalConferencesPage,
  })),
);
const PortalMaterialsPage = lazyWithRetry(() =>
  import('../features/portal/materials-page').then((m) => ({
    default: m.PortalMaterialsPage,
  })),
);
const PortalDiscussionsPage = lazyWithRetry(() =>
  import('../features/portal/discussions-page').then((m) => ({
    default: m.PortalDiscussionsPage,
  })),
);
const PortalQuizzesPage = lazyWithRetry(() =>
  import('../features/portal/quizzes-page').then((m) => ({
    default: m.PortalQuizzesPage,
  })),
);

function RootRedirect() {
  const { data: session, isLoading } = useSession();
  const { data: setup, isLoading: setupLoading } = useSetupStatus();

  if (isLoading || setupLoading) {
    return <LoadingScreen />;
  }

  if (session?.user) {
    return <Navigate to={homeForRole(session.user.role)} replace />;
  }

  if (setup?.needsSetup) {
    return <Navigate to="/setup" replace />;
  }

  return <Navigate to="/login" replace />;
}

function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-background px-6 text-center">
      <div>
        <img
          src="/brand/product/not-found-404-mark-light.svg"
          alt=""
          className="mx-auto mb-4 h-32 w-auto"
        />
        <h1 className="font-heading text-2xl font-semibold">Page not found</h1>
        <Link className="mt-4 inline-block text-primary underline" to="/">
          Go home
        </Link>
      </div>
    </main>
  );
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <ErrorBoundary>
        <Suspense fallback={<LoadingScreen />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/apply" element={<ApplyPage />} />
          <Route path="/setup" element={<SetupWizard />} />

          <Route
            path="/admin"
            element={
              <RequireAuth roles={STAFF_ROLES}>
                <StaffShell />
              </RequireAuth>
            }
          >
            <Route index element={<AdminDashboard />} />
            <Route path="analytics" element={<AnalyticsPage />} />
            <Route path="academics" element={<AcademicsPage />} />
            <Route path="admissions" element={<AdmissionsPage />} />
            <Route path="announcements" element={<AnnouncementsPage />} />
            <Route path="communications" element={<CommunicationsPage />} />
            <Route path="consent" element={<ConsentPage />} />
            <Route path="surveys" element={<SurveysPage />} />
            <Route path="conferences" element={<ConferencesPage />} />
            <Route path="operations" element={<OperationsPage />} />
            <Route path="students" element={<StudentsPage />} />
            <Route path="alumni" element={<AlumniPage />} />
            <Route path="students/slips" element={<StudentSlipsPage />} />
            <Route path="students/:id" element={<StudentProfilePage />} />
            <Route path="students/:id/transcript" element={<TranscriptPage />} />
            <Route path="students/:id/id-card" element={<StudentIdCardPage />} />
            <Route path="staff" element={<StaffPage />} />
            <Route path="staff/:id" element={<StaffProfilePage />} />
            <Route path="leave" element={<LeavePage />} />
            <Route path="payroll" element={<PayrollPage />} />
            <Route path="appraisals" element={<AppraisalsPage />} />
            <Route path="attendance" element={<AttendancePage />} />
            <Route path="assessments" element={<AssessmentsPage />} />
            <Route path="assignments" element={<AssignmentsPage />} />
            <Route path="results" element={<ResultsPage />} />
            <Route path="fees" element={<FeesPage />} />
            <Route path="ledger" element={<LedgerPage />} />
            <Route path="bank" element={<BankPage />} />
            <Route path="fees/debtors/:studentId/statement" element={<DebtorStatementPage />} />
            <Route path="cbt" element={<CbtPage />} />
            <Route
              path="platform"
              element={
                <RequireAuth roles={['super_admin']}>
                  <PlatformPage />
                </RequireAuth>
              }
            />
            <Route path="settings" element={<SettingsPage />} />
            <Route
              path="audit-log"
              element={
                <RequireAuth roles={ROLE_GROUPS.admin}>
                  <AuditLogPage />
                </RequireAuth>
              }
            />
            <Route
              path="export"
              element={
                <RequireAuth roles={ROLE_GROUPS.admin}>
                  <ExportPage />
                </RequireAuth>
              }
            />
          </Route>

          <Route
            path="/portal"
            element={
              <RequireAuth roles={['student', 'parent']}>
                <PortalShell />
              </RequireAuth>
            }
          >
            <Route index element={<PortalHome />} />
            <Route path="attendance" element={<PortalAttendancePage />} />
            <Route path="results" element={<PortalResultsPage />} />
            <Route path="fees" element={<PortalFeesPage />} />
            <Route path="assignments" element={<PortalAssignmentsPage />} />
            <Route path="timetable" element={<PortalTimetablePage />} />
            <Route path="services" element={<PortalServicesPage />} />
            <Route path="wellbeing" element={<PortalWellbeingPage />} />
            <Route path="consent" element={<PortalConsentPage />} />
            <Route path="surveys" element={<PortalSurveysPage />} />
            <Route path="conferences" element={<PortalConferencesPage />} />
            <Route path="materials" element={<PortalMaterialsPage />} />
            <Route path="discussions" element={<PortalDiscussionsPage />} />
            <Route path="quizzes" element={<PortalQuizzesPage />} />
          </Route>

          <Route
            path="/exam/:id"
            element={
              <RequireAuth>
                <ExamShell />
              </RequireAuth>
            }
          >
            <Route index element={<ExamRoom />} />
          </Route>

          <Route
            path="/results/:id/report"
            element={
              <RequireAuth>
                <ReportCardPage />
              </RequireAuth>
            }
          />

          <Route
            path="/account/password"
            element={
              <RequireAuth>
                <ChangePasswordPage />
              </RequireAuth>
            }
          />

          <Route path="/" element={<RootRedirect />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
      </ErrorBoundary>
    </BrowserRouter>
  );
}

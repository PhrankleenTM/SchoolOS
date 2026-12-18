import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ArrowRight,
  BookOpen,
  CalendarCheck,
  ClipboardList,
  GraduationCap,
  HeartPulse,
  Receipt,
  UserPlus,
  Users,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { apiFetch } from '../../lib/api';
import { roleLabel } from '../../lib/roles';
import { useSession } from '../../lib/session';

const naira = (kobo: number) =>
  `₦${(kobo / 100).toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;

function StatCard({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: ReactNode;
}) {
  return (
    <Card className="card-lift">
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle>
        {icon}
      </CardHeader>
      <CardContent>
        <p className="break-words font-heading text-2xl font-semibold">{value}</p>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </CardContent>
    </Card>
  );
}

type Overview = {
  term: { id: string; name: string } | null;
  students: number;
  staff: number;
  enrollment: { levelName: string | null; students: number }[];
  attendance: { total: number; present: number; rate: number | null };
  fees: {
    expected: number;
    collected: number;
    outstanding: number;
    collectionRate: number | null;
  };
  results: { count: number; average: number | null; published: number };
  cbt: { exams: number; submitted: number };
};

type Summary = {
  liveExams: { id: string; title: string; status: string }[];
};

export function LeadershipDashboard({ role }: { role: string }) {
  const { data: session } = useSession();
  const overview = useQuery({
    queryKey: ['analytics-overview'],
    queryFn: () => apiFetch<Overview>('/api/analytics/overview'),
  });
  const summary = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: () => apiFetch<Summary>('/api/dashboard/summary'),
  });

  const data = overview.data;
  const maxEnrollment = Math.max(1, ...(data?.enrollment ?? []).map((row) => row.students));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">
          Welcome, {session?.user.name ?? 'Leader'}
        </h1>
        <p className="text-muted-foreground">
          {roleLabel(role)} overview
          {data?.term ? ` · ${data.term.name} term` : ''}.
        </p>
      </div>

      <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Students"
          value={String(data?.students ?? '...')}
          hint={`${data?.staff ?? '...'} staff`}
          icon={<Users className="size-5 text-primary" aria-hidden="true" />}
        />
        <StatCard
          label="Attendance"
          value={data?.attendance.rate === null ? 'No data' : `${data?.attendance.rate ?? '...'}%`}
          hint={data ? `${data.attendance.present} of ${data.attendance.total} records` : undefined}
          icon={<CalendarCheck className="size-5 text-primary" aria-hidden="true" />}
        />
        <StatCard
          label="Fee collection"
          value={
            data?.fees.collectionRate === null
              ? 'No data'
              : `${data?.fees.collectionRate ?? '...'}%`
          }
          hint={data ? `${naira(data.fees.collected)} of ${naira(data.fees.expected)}` : undefined}
          icon={<Receipt className="size-5 text-primary" aria-hidden="true" />}
        />
        <StatCard
          label="Average result"
          value={data?.results.average === null ? 'No data' : String(data?.results.average ?? '...')}
          hint={data ? `${data.results.published} of ${data.results.count} published` : undefined}
          icon={<GraduationCap className="size-5 text-primary" aria-hidden="true" />}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Enrollment by class</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            {(data?.enrollment ?? []).length === 0 ? (
              <p className="text-muted-foreground">No students yet.</p>
            ) : (
              data?.enrollment.map((row) => (
                <div key={row.levelName ?? 'unassigned'} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{row.levelName ?? 'Unassigned'}</span>
                    <span className="text-muted-foreground">{row.students}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-[width] duration-300"
                      style={{ width: `${Math.round((row.students / maxEnrollment) * 100)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Live exams</CardTitle>
            <Link to="/admin/cbt" className="text-sm text-primary underline">
              CBT
            </Link>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            {(summary.data?.liveExams ?? []).length === 0 ? (
              <p className="text-muted-foreground">No exams are live right now.</p>
            ) : (
              summary.data?.liveExams.map((exam) => (
                <Link
                  key={exam.id}
                  to="/admin/cbt"
                  className="flex min-h-11 items-center justify-between rounded-md border border-border px-3 hover:bg-muted"
                >
                  <span className="flex items-center gap-2">
                    <ClipboardList className="size-4 text-primary" aria-hidden="true" />
                    {exam.title}
                  </span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

type Application = {
  id: string;
  firstName: string;
  lastName: string;
  status: string;
  classLevelName: string | null;
  createdAt: string;
};

export function RegistrarDashboard() {
  const { data: session } = useSession();
  const applications = useQuery({
    queryKey: ['applications', '', ''],
    queryFn: () => apiFetch<Application[]>('/api/applications'),
  });
  const summary = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: () => apiFetch<{ students: number }>('/api/dashboard/summary'),
  });

  const rows = applications.data ?? [];
  const byStatus = rows.reduce<Record<string, number>>((accumulator, row) => {
    accumulator[row.status] = (accumulator[row.status] ?? 0) + 1;
    return accumulator;
  }, {});

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">
          Welcome, {session?.user.name ?? 'Registrar'}
        </h1>
        <p className="text-muted-foreground">Admissions and student records.</p>
      </div>

      <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Students"
          value={String(summary.data?.students ?? '...')}
          icon={<Users className="size-5 text-primary" aria-hidden="true" />}
        />
        <StatCard
          label="Applications"
          value={String(rows.length)}
          icon={<UserPlus className="size-5 text-primary" aria-hidden="true" />}
        />
        <StatCard
          label="Awaiting action"
          value={String((byStatus.new ?? 0) + (byStatus.screening ?? 0))}
          icon={<ClipboardList className="size-5 text-primary" aria-hidden="true" />}
        />
        <StatCard
          label="Offered"
          value={String(byStatus.offered ?? 0)}
          icon={<GraduationCap className="size-5 text-primary" aria-hidden="true" />}
        />
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Recent applications</CardTitle>
          <Link to="/admin/admissions" className="text-sm text-primary underline">
            Admissions
          </Link>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-sm">
          {rows.length === 0 ? (
            <p className="text-muted-foreground">No applications yet.</p>
          ) : (
            rows.slice(0, 6).map((row) => (
              <div
                key={row.id}
                className="flex min-h-11 items-center justify-between gap-2 rounded-md border border-border px-3"
              >
                <span>
                  <span className="font-medium">
                    {row.firstName} {row.lastName}
                  </span>
                  <span className="ml-2 text-xs text-muted-foreground">
                    {row.classLevelName ?? 'No class'}
                  </span>
                </span>
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs capitalize">
                  {row.status}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

type SupportData = {
  counts: { behaviour: number; health: number; counselling: number; activePlans: number };
  recentBehaviour: {
    id: string;
    studentId: string;
    studentName: string;
    type: string;
    description: string;
    occurredAt: string;
  }[];
  recentHealth: {
    id: string;
    studentId: string;
    studentName: string;
    complaint: string;
    visitedAt: string;
  }[];
  recentPlans: {
    id: string;
    studentId: string;
    studentName: string;
    title: string;
    category: string | null;
    status: string;
  }[];
};

export function SupportDashboard() {
  const { data: session } = useSession();
  const support = useQuery({
    queryKey: ['dashboard-support'],
    queryFn: () => apiFetch<SupportData>('/api/dashboard/support'),
  });

  const data = support.data;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">
          Welcome, {session?.user.name ?? 'Support staff'}
        </h1>
        <p className="text-muted-foreground">Student wellbeing at a glance.</p>
      </div>

      <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Behaviour records"
          value={String(data?.counts.behaviour ?? '...')}
          icon={<Activity className="size-5 text-primary" aria-hidden="true" />}
        />
        <StatCard
          label="Clinic visits"
          value={String(data?.counts.health ?? '...')}
          icon={<HeartPulse className="size-5 text-primary" aria-hidden="true" />}
        />
        <StatCard
          label="Counselling sessions"
          value={String(data?.counts.counselling ?? '...')}
          icon={<BookOpen className="size-5 text-primary" aria-hidden="true" />}
        />
        <StatCard
          label="Active support plans"
          value={String(data?.counts.activePlans ?? '...')}
          icon={<ClipboardList className="size-5 text-primary" aria-hidden="true" />}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent clinic visits</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            {(data?.recentHealth ?? []).length === 0 ? (
              <p className="text-muted-foreground">No visits recorded.</p>
            ) : (
              data?.recentHealth.map((row) => (
                <Link
                  key={row.id}
                  to={`/admin/students/${row.studentId}`}
                  className="flex min-h-11 items-center justify-between gap-2 rounded-md border border-border px-3 hover:bg-muted"
                >
                  <span>
                    <span className="font-medium">{row.studentName}</span>
                    <span className="ml-2 text-xs text-muted-foreground">{row.complaint}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">{row.visitedAt}</span>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Support plans</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            {(data?.recentPlans ?? []).length === 0 ? (
              <p className="text-muted-foreground">No support plans yet.</p>
            ) : (
              data?.recentPlans.map((row) => (
                <Link
                  key={row.id}
                  to={`/admin/students/${row.studentId}`}
                  className="flex min-h-11 items-center justify-between gap-2 rounded-md border border-border px-3 hover:bg-muted"
                >
                  <span>
                    <span className="font-medium">{row.title}</span>
                    <span className="ml-2 text-xs text-muted-foreground">
                      {row.studentName}
                    </span>
                  </span>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-xs capitalize">
                    {row.status}
                  </span>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

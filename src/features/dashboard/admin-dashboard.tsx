import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Banknote,
  CalendarCheck,
  ClipboardList,
  Receipt,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { apiFetch } from '../../lib/api';
import { effectiveRoles, useSession } from '../../lib/session';
import { BursarDashboard } from './bursar-dashboard';
import {
  LeadershipDashboard,
  RegistrarDashboard,
  SupportDashboard,
} from './role-dashboards';
import { TeacherDashboard } from './teacher-dashboard';

type Summary = {
  students: number;
  attendance: { rate: number | null; marked: number };
  fees: { expected: number; collected: number; outstanding: number };
  currentTerm: { id: string; name: string } | null;
  liveExams: { id: string; title: string; status: string }[];
  recentActivity: { id: string; action: string; createdAt: string }[];
};

type Notification = {
  id: string;
  title: string;
  body: string | null;
  readAt: string | null;
  createdAt: string;
};

const naira = (kobo: number) =>
  `₦${(kobo / 100).toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;

export function AdminDashboard() {
  const { data: session } = useSession();
  const roles = effectiveRoles(session?.user);
  const role =
    [
      'super_admin',
      'school_admin',
      'principal',
      'vice_principal',
      'dean_of_studies',
      'registrar',
      'counselor',
      'nurse',
      'bursar',
      'accountant',
      'teacher',
    ].find((candidate) => roles.includes(candidate)) ??
    session?.user.role ??
    '';

  if (role === 'teacher') return <TeacherDashboard />;
  if (role === 'bursar' || role === 'accountant') return <BursarDashboard />;
  if (role === 'registrar') return <RegistrarDashboard />;
  if (role === 'counselor' || role === 'nurse') return <SupportDashboard />;
  if (role === 'principal' || role === 'vice_principal' || role === 'dean_of_studies') {
    return <LeadershipDashboard role={role} />;
  }
  return <SchoolDashboard />;
}

function SchoolDashboard() {
  const { data: session } = useSession();
  const queryClient = useQueryClient();

  const summary = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: () => apiFetch<Summary>('/api/dashboard/summary'),
    retry: false,
  });
  const notifications = useQuery({
    queryKey: ['notifications'],
    queryFn: () =>
      apiFetch<{ rows: Notification[]; unread: number }>('/api/notifications'),
  });

  const markRead = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });
  const readAll = useMutation({
    mutationFn: () => apiFetch('/api/notifications/read-all', { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const data = summary.data;
  const stats = [
    { label: 'Students', value: data ? String(data.students) : '...', icon: Users },
    {
      label: "Today's attendance",
      value:
        data === undefined
          ? '...'
          : data.attendance.rate === null
            ? 'No data'
            : `${data.attendance.rate}%`,
      icon: CalendarCheck,
    },
    {
      label: 'Fees collected',
      value: data ? naira(data.fees.collected) : '...',
      icon: Receipt,
    },
    {
      label: 'Fees outstanding',
      value: data ? naira(data.fees.outstanding) : '...',
      icon: Banknote,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">
          Welcome, {session?.user.name ?? 'Admin'}
        </h1>
        <p className="text-muted-foreground">
          Here is the state of the school today
          {data?.currentTerm ? ` (${data.currentTerm.name} term)` : ''}.
        </p>
      </div>

      <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.label}>
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {stat.label}
              </CardTitle>
              <stat.icon className="size-5 text-primary" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <p className="font-heading text-2xl font-semibold">{stat.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Live exams</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            {(data?.liveExams ?? []).length === 0 ? (
              <p className="text-muted-foreground">No exams are live right now.</p>
            ) : (
              data?.liveExams.map((exam) => (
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

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>
              Notifications
              {notifications.data?.unread ? ` (${notifications.data.unread})` : ''}
            </CardTitle>
            <Button
              variant="ghost"
              onClick={() => readAll.mutate()}
              disabled={!notifications.data?.unread}
              loading={readAll.isPending}
            >
              Mark all read
            </Button>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            {(notifications.data?.rows ?? []).length === 0 ? (
              <p className="text-muted-foreground">Nothing yet.</p>
            ) : (
              notifications.data?.rows.slice(0, 5).map((row) => (
                <div
                  key={row.id}
                  className="flex items-start justify-between gap-2 rounded-md border border-border p-3"
                >
                  <div>
                    <p className={row.readAt ? 'text-muted-foreground' : 'font-medium'}>
                      {row.title}
                    </p>
                    {row.body ? (
                      <p className="text-xs text-muted-foreground">{row.body}</p>
                    ) : null}
                  </div>
                  {!row.readAt ? (
                    <Button variant="ghost" size="icon" onClick={() => markRead.mutate(row.id)}>
                      <span aria-hidden="true">·</span>
                      <span className="sr-only">Mark {row.title} as read</span>
                    </Button>
                  ) : null}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent activity</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col divide-y divide-border text-sm">
            {(data?.recentActivity ?? []).length === 0 ? (
              <li className="py-2 text-muted-foreground">No activity logged yet.</li>
            ) : (
              data?.recentActivity.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                  <span className="capitalize">{item.action.replaceAll('_', ' ')}</span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(item.createdAt).toLocaleString()}
                  </span>
                </li>
              ))
            )}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

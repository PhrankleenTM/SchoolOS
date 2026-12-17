import { useQuery } from '@tanstack/react-query';
import { Activity, ArrowLeft, BookOpen, CalendarCheck, ClipboardList, Users } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table';
import { apiFetch } from '../../lib/api';
import { cn } from '../../lib/cn';

type Statement = {
  profile: {
    id: string;
    userId: string;
    name: string;
    email: string | null;
    phone: string | null;
    role: string;
    status: string;
    lastLoginAt: string | null;
    joinedAt: string;
    designation: string | null;
    employeeNumber: string | null;
    dateHired: string | null;
  };
  stats: {
    assignments: number;
    classes: number;
    scoresEntered: number;
    attendanceMarked: number;
    examsCreated: number;
  };
  assignments: {
    id: string;
    classId: string;
    className: string;
    levelName: string;
    subjectName: string;
    termName: string;
    termIsCurrent: boolean;
  }[];
  activity: { id: string; action: string; entity: string | null; createdAt: string }[];
};

const TABS = ['Overview', 'Teaching', 'Activity'] as const;
type Tab = (typeof TABS)[number];

const roleLabels: Record<string, string> = {
  school_admin: 'School admin',
  bursar: 'Bursar',
  exam_officer: 'Exam officer',
  teacher: 'Teacher',
  super_admin: 'Super admin',
};

const day = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString('en-NG', { dateStyle: 'medium' }) : '-';

function Stat({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string | number;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-center gap-2 text-muted-foreground">
        {icon}
        <span className="text-xs font-medium uppercase tracking-wide">{label}</span>
      </div>
      <p className="mt-2 font-heading text-xl font-semibold">{value}</p>
    </div>
  );
}

export function StaffProfilePage() {
  const { id } = useParams();
  const [tab, setTab] = useState<Tab>('Overview');

  const { data, isLoading, error } = useQuery({
    queryKey: ['staff-statement', id],
    queryFn: () => apiFetch<Statement>(`/api/staff/${id}/statement`),
    enabled: Boolean(id),
  });

  if (isLoading) {
    return <p className="p-6 text-sm text-muted-foreground">Loading staff member...</p>;
  }
  if (error || !data) {
    return (
      <p className="p-6 text-sm text-muted-foreground">
        This staff member could not be loaded. They may have been removed.
      </p>
    );
  }

  const { profile, stats, assignments, activity } = data;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          to="/admin/staff"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to staff
        </Link>
        <h1 className="mt-1 font-heading text-2xl font-semibold">{profile.name}</h1>
        <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
          <span>{roleLabels[profile.role] ?? profile.role}</span>
          <span aria-hidden="true">·</span>
          <span className="capitalize">{profile.status}</span>
          {profile.designation ? (
            <>
              <span aria-hidden="true">·</span>
              <span>{profile.designation}</span>
            </>
          ) : null}
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Staff sections"
        className="flex flex-wrap gap-1 rounded-lg border border-border bg-card p-1"
      >
        {TABS.map((item) => (
          <button
            key={item}
            role="tab"
            type="button"
            aria-selected={tab === item}
            onClick={() => setTab(item)}
            className={cn(
              'rounded-md px-3 py-2 text-sm font-medium transition-colors',
              tab === item
                ? 'bg-primary text-on-primary'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            {item}
          </button>
        ))}
      </div>

      {tab === 'Overview' ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Stat
              icon={<BookOpen className="size-4" aria-hidden="true" />}
              label="Subjects"
              value={stats.assignments}
            />
            <Stat
              icon={<Users className="size-4" aria-hidden="true" />}
              label="Classes"
              value={stats.classes}
            />
            <Stat
              icon={<ClipboardList className="size-4" aria-hidden="true" />}
              label="Scores entered"
              value={stats.scoresEntered}
            />
            <Stat
              icon={<CalendarCheck className="size-4" aria-hidden="true" />}
              label="Registers marked"
              value={stats.attendanceMarked}
            />
            <Stat
              icon={<Activity className="size-4" aria-hidden="true" />}
              label="Exams created"
              value={stats.examsCreated}
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Profile</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm sm:grid-cols-2">
              <p>
                <span className="text-muted-foreground">Email: </span>
                {profile.email ?? '-'}
              </p>
              <p>
                <span className="text-muted-foreground">Phone: </span>
                {profile.phone ?? '-'}
              </p>
              <p>
                <span className="text-muted-foreground">Employee number: </span>
                {profile.employeeNumber ?? '-'}
              </p>
              <p>
                <span className="text-muted-foreground">Date hired: </span>
                {day(profile.dateHired)}
              </p>
              <p>
                <span className="text-muted-foreground">Joined: </span>
                {day(profile.joinedAt)}
              </p>
              <p>
                <span className="text-muted-foreground">Last login: </span>
                {profile.lastLoginAt ? new Date(profile.lastLoginAt).toLocaleString() : '-'}
              </p>
            </CardContent>
          </Card>
        </>
      ) : null}

      {tab === 'Teaching' ? (
        <Card>
          <CardHeader>
            <CardTitle>Class and subject assignments</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Term</TableHead>
                  <TableHead>Class</TableHead>
                  <TableHead>Subject</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assignments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center text-muted-foreground">
                      No teaching assignments.
                    </TableCell>
                  </TableRow>
                ) : (
                  assignments.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="capitalize">
                        {row.termName}
                        {row.termIsCurrent ? (
                          <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                            current
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        {row.levelName} {row.className}
                      </TableCell>
                      <TableCell>{row.subjectName}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}

      {tab === 'Activity' ? (
        <Card>
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
          </CardHeader>
          <CardContent>
            {activity.length === 0 ? (
              <p className="text-sm text-muted-foreground">No activity logged yet.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border text-sm">
                {activity.map((row) => (
                  <li key={row.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="capitalize">
                      {row.action.replaceAll('_', ' ')}
                      {row.entity ? ` · ${row.entity}` : ''}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {new Date(row.createdAt).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

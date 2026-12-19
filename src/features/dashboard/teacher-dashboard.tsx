import { useQuery } from '@tanstack/react-query';
import { CalendarCheck, ClipboardList, GraduationCap, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { apiFetch } from '../../lib/api';
import { useSession } from '../../lib/session';

type Assignment = {
  classId: string;
  className: string;
  levelName: string;
  subjectId: string;
  subjectName: string;
  students: number;
  scoresEntered: number;
  expectedScores: number;
};

type TeacherSummary = {
  currentTerm: { id: string; name: string } | null;
  assignments: Assignment[];
  attendanceToday: {
    classId: string;
    className: string | null;
    levelName: string | null;
    marked: number;
    students: number;
  }[];
  liveExams: { id: string; title: string; status: string; startAt: string | null }[];
};

export function TeacherDashboard() {
  const { data: session } = useSession();
  const summary = useQuery({
    queryKey: ['dashboard-teacher'],
    queryFn: () => apiFetch<TeacherSummary>('/api/dashboard/teacher'),
    retry: false,
  });

  const data = summary.data;
  const classMap = new Map((data?.attendanceToday ?? []).map((row) => [row.classId, row]));
  const studentCount = [...classMap.values()].reduce((sum, row) => sum + row.students, 0);

  const stats = [
    {
      label: 'My subjects',
      value: data ? String(data.assignments.length) : '...',
      icon: ClipboardList,
    },
    {
      label: 'My classes',
      value: data ? String(classMap.size) : '...',
      icon: Users,
    },
    {
      label: 'Students reached',
      value: data ? String(studentCount) : '...',
      icon: GraduationCap,
    },
    {
      label: 'Live exams',
      value: data ? String(data.liveExams.length) : '...',
      icon: CalendarCheck,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">
          Welcome, {session?.user.name ?? 'Teacher'}
        </h1>
        <p className="text-muted-foreground">
          Your classes and subjects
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
            <CardTitle>Score entry progress</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            {(data?.assignments ?? []).length === 0 ? (
              <p className="text-muted-foreground">
                No subjects are assigned to you this term.
              </p>
            ) : (
              data?.assignments.map((row) => {
                const percent =
                  row.expectedScores === 0
                    ? 0
                    : Math.min(100, Math.round((row.scoresEntered / row.expectedScores) * 100));
                return (
                  <Link
                    key={`${row.classId}:${row.subjectId}`}
                    to="/admin/assessments"
                    className="flex flex-col gap-1 rounded-md border border-border p-3 hover:bg-muted"
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-medium">
                        {row.levelName} {row.className} · {row.subjectName}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {row.scoresEntered} / {row.expectedScores}
                      </span>
                    </span>
                    <span className="h-2 overflow-hidden rounded-full bg-muted">
                      <span
                        className="block h-full rounded-full bg-primary"
                        style={{ width: `${percent}%` }}
                      />
                    </span>
                  </Link>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Attendance today</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            {(data?.attendanceToday ?? []).length === 0 ? (
              <p className="text-muted-foreground">
                You are not a form teacher of any class.
              </p>
            ) : (
              data?.attendanceToday.map((row) => (
                <Link
                  key={row.classId}
                  to="/admin/attendance"
                  className="flex min-h-11 items-center justify-between rounded-md border border-border px-3 hover:bg-muted"
                >
                  <span>
                    {row.levelName} {row.className}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {row.marked} / {row.students} marked
                  </span>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>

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
                <span>{exam.title}</span>
                <span className="text-xs capitalize text-muted-foreground">{exam.status}</span>
              </Link>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

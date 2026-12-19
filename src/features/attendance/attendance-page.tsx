import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCheck, Download, Save } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table';
import { ApiError, apiFetch } from '../../lib/api';
import { effectiveRoles, useSession } from '../../lib/session';
import { isTeacherScoped } from '../../lib/roles';
import { cn } from '../../lib/cn';

type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';

type RosterRow = {
  studentId: string;
  name: string;
  regNumber: string | null;
  status: AttendanceStatus | null;
  note: string | null;
};

type Roster = { date: string; rows: RosterRow[] };
type ClassRow = {
  id: string;
  name: string;
  levelName: string;
  classTeacherId: string | null;
};
type Summary = { date: string; counts: Record<string, number> };

const statuses: { value: AttendanceStatus; label: string; short: string }[] = [
  { value: 'present', label: 'Present', short: 'P' },
  { value: 'absent', label: 'Absent', short: 'A' },
  { value: 'late', label: 'Late', short: 'L' },
  { value: 'excused', label: 'Excused', short: 'E' },
];

function today(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

export function AttendancePage() {
  const { data: session } = useSession();
  const isTeacher = isTeacherScoped(effectiveRoles(session?.user));
  const queryClient = useQueryClient();
  const [classId, setClassId] = useState('');
  const [date, setDate] = useState(today());
  const [marks, setMarks] = useState<Record<string, AttendanceStatus | 'none'>>({});

  const classes = useQuery({
    queryKey: ['classes'],
    queryFn: () => apiFetch<ClassRow[]>('/api/academics/classes'),
  });

  const roster = useQuery({
    queryKey: ['attendance-roster', classId, date],
    queryFn: () =>
      apiFetch<Roster>(`/api/attendance/roster?classId=${classId}&date=${date}`),
    enabled: Boolean(classId),
  });

  const summary = useQuery({
    queryKey: ['attendance-summary', classId, date],
    queryFn: () =>
      apiFetch<Summary>(`/api/attendance/summary?classId=${classId}&date=${date}`),
    enabled: Boolean(classId),
  });

  const absentees = useQuery({
    queryKey: ['attendance-absentees', date],
    queryFn: () =>
      apiFetch<{
        date: string;
        rows: {
          id: string;
          name: string;
          regNumber: string | null;
          levelName: string;
          className: string;
        }[];
      }>(`/api/attendance/absentees?date=${date}`),
  });

  const serverStatus: Record<string, AttendanceStatus | undefined> = Object.fromEntries(
    (roster.data?.rows ?? []).map((row) => [row.studentId, row.status ?? undefined]),
  );

  const effective = (studentId: string): AttendanceStatus | undefined => {
    const edited = marks[studentId];
    if (edited === 'none') return undefined;
    return edited ?? serverStatus[studentId];
  };

  const save = useMutation({
    mutationFn: () => {
      const records = (roster.data?.rows ?? [])
        .map((row) => {
          const edited = marks[row.studentId];
          if (edited === 'none') return { studentId: row.studentId, status: 'none' as const };
          const status = edited ?? serverStatus[row.studentId];
          return status ? { studentId: row.studentId, status } : null;
        })
        .filter(
          (row): row is { studentId: string; status: AttendanceStatus | 'none' } =>
            Boolean(row),
        );
      return apiFetch<{ saved: number; cleared: number }>('/api/attendance', {
        method: 'POST',
        body: JSON.stringify({ classId, date, records }),
      });
    },
    onSuccess: () => {
      setMarks({});
      queryClient.invalidateQueries({ queryKey: ['attendance-roster', classId, date] });
      queryClient.invalidateQueries({ queryKey: ['attendance-summary', classId, date] });
      queryClient.invalidateQueries({ queryKey: ['attendance-today'] });
    },
  });

  const rows = roster.data?.rows ?? [];
  const formClasses = (classes.data ?? []).filter(
    (row) => !isTeacher || row.classTeacherId === session?.user.id,
  );
  const markedCount = rows.filter((row) => effective(row.studentId)).length;
  const localCounts = rows.reduce<Record<string, number>>((accumulator, row) => {
    const status = effective(row.studentId);
    if (status) accumulator[status] = (accumulator[status] ?? 0) + 1;
    return accumulator;
  }, {});

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold">Attendance</h1>
          <p className="text-muted-foreground">Mark a class register for the day.</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground" htmlFor="att-class">
              Class
            </label>
            <select
              id="att-class"
              className="h-11 rounded-md border border-border bg-card px-3 text-sm"
              value={classId}
              onChange={(event) => {
                setClassId(event.target.value);
                setMarks({});
              }}
            >
              <option value="">
                {isTeacher ? 'Select your form class' : 'Select class'}
              </option>
              {(classes.data ?? [])
                .filter((row) => !isTeacher || row.classTeacherId === session?.user.id)
                .map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.levelName} {row.name}
                  </option>
                ))}
            </select>
            {isTeacher && formClasses.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No form class is assigned to you. Ask the principal to assign one.
              </p>
            ) : null}
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground" htmlFor="att-date">
              Date
            </label>
            <Input
              id="att-date"
              type="date"
              className="w-44"
              value={date}
              onChange={(event) => {
                setDate(event.target.value);
                setMarks({});
              }}
            />
          </div>
        </div>
      </div>

      {classId ? (
        <Card>
          <CardContent className="flex flex-col gap-4 pt-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2 text-sm">
                {statuses.map((item) => (
                  <span
                    key={item.value}
                    className="rounded-full border border-border bg-card px-3 py-1"
                  >
                    {item.label}: <strong>{localCounts[item.value] ?? 0}</strong>
                  </span>
                ))}
                <span className="rounded-full border border-dashed border-border px-3 py-1 text-muted-foreground">
                  Unmarked: {rows.length - markedCount}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  onClick={() =>
                    setMarks(
                      Object.fromEntries(rows.map((row) => [row.studentId, 'present' as const])),
                    )
                  }
                  disabled={rows.length === 0}
                >
                  <CheckCheck className="size-4" aria-hidden="true" />
                  Mark all present
                </Button>
                <a
                  href={`/api/attendance/export?classId=${classId}&date=${date}`}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-border bg-card px-4 text-sm font-medium hover:bg-muted"
                >
                  <Download className="size-4" aria-hidden="true" />
                  Export CSV
                </a>
                <Button onClick={() => save.mutate()} disabled={markedCount === 0} loading={save.isPending}>
                  <Save className="size-4" aria-hidden="true" />
                  {save.isPending ? 'Saving...' : 'Save register'}
                </Button>
              </div>
            </div>

            {save.error ? (
              <p role="alert" className="text-sm text-destructive">
                {save.error instanceof ApiError ? save.error.message : 'Could not save'}
              </p>
            ) : null}

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={2} className="text-center text-muted-foreground">
                      No students in this class
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((row) => (
                    <TableRow key={row.studentId}>
                      <TableCell>
                        <p className="font-medium">{row.name}</p>
                        <p className="font-mono text-xs text-muted-foreground">
                          {row.regNumber ?? 'No reg number'}
                        </p>
                      </TableCell>
                      <TableCell>
                        <div
                          className="flex flex-wrap gap-1"
                          role="group"
                          aria-label={`Attendance for ${row.name}`}
                        >
                          {statuses.map((item) => {
                            const active = effective(row.studentId) === item.value;
                            return (
                              <button
                                key={item.value}
                                type="button"
                                aria-pressed={active}
                                title={item.label}
                                onClick={() =>
                                  setMarks((current) => ({
                                    ...current,
                                    [row.studentId]: active ? 'none' : item.value,
                                  }))
                                }
                                className={cn(
                                  'h-11 min-w-11 rounded-md border px-2 text-sm font-medium transition-colors',
                                  active
                                    ? item.value === 'absent'
                                      ? 'border-destructive bg-destructive text-on-destructive'
                                      : 'border-primary bg-primary text-on-primary'
                                    : 'border-border bg-card text-muted-foreground hover:bg-muted',
                                )}
                              >
                                {item.short}
                              </button>
                            );
                          })}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>

            <p className="text-xs text-muted-foreground">
              Saved for {date}:{' '}
              {Object.entries(summary.data?.counts ?? {})
                .map(([status, value]) => `${status} ${value}`)
                .join(', ') || 'nothing yet'}
              .
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Select a class to see its roster.
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="flex flex-col gap-3 pt-6">
          <h2 className="font-heading text-lg font-semibold">Absentees on {date}</h2>
          {(absentees.data?.rows ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No absentees recorded for this date.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Class</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {absentees.data?.rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <p className="font-medium">{row.name}</p>
                      <p className="font-mono text-xs text-muted-foreground">
                        {row.regNumber ?? 'No reg number'}
                      </p>
                    </TableCell>
                    <TableCell>
                      {row.levelName} {row.className}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

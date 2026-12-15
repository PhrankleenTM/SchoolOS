import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { apiFetch } from '../../lib/api';
import { useConfig } from '../../lib/session';

type StudentRow = {
  id: string;
  name: string;
  regNumber: string | null;
  className: string | null;
  levelName: string | null;
};

type StudentList = { rows: StudentRow[]; total: number };
type ClassRow = { id: string; name: string; levelName: string };

function Slip({ student, school }: { student: StudentRow; school: string }) {
  return (
    <article className="break-inside-avoid rounded-lg border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
        <span className="font-heading text-sm font-semibold">{school}</span>
        <span className="text-xs text-muted-foreground">Student ID</span>
      </div>
      <p className="mt-3 text-base font-medium">{student.name}</p>
      <p className="font-mono text-sm text-foreground">{student.regNumber ?? 'No reg number'}</p>
      <p className="text-xs text-muted-foreground">
        {student.levelName && student.className
          ? `${student.levelName} ${student.className}`
          : 'Unassigned class'}
      </p>
      <p className="mt-3 text-[10px] text-muted-foreground">
        Keep this slip safe. Sign in with your registration number and password.
      </p>
    </article>
  );
}

export function StudentSlipsPage() {
  const [classId, setClassId] = useState('');
  const { data: config } = useConfig();
  const schoolName = config?.school?.name ?? 'School';

  const classes = useQuery({
    queryKey: ['classes'],
    queryFn: () => apiFetch<ClassRow[]>('/api/academics/classes'),
  });

  const params = new URLSearchParams({ pageSize: '50' });
  if (classId) params.set('classId', classId);

  const students = useQuery({
    queryKey: ['slips', classId],
    queryFn: () => apiFetch<StudentList>(`/api/students?${params.toString()}`),
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="font-heading text-2xl font-semibold">Student slips</h1>
          <p className="text-muted-foreground">Printable ID slips, up to 50 per class.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Filter slips by class"
            className="h-11 rounded-md border border-border bg-card px-3 text-sm"
            value={classId}
            onChange={(event) => setClassId(event.target.value)}
          >
            <option value="">All classes</option>
            {(classes.data ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.levelName} {row.name}
              </option>
            ))}
          </select>
          <Button onClick={() => window.print()}>
            <Printer className="size-4" aria-hidden="true" />
            Print
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-2 print:gap-3">
        {(students.data?.rows ?? []).map((student) => (
          <Slip key={student.id} student={student} school={schoolName} />
        ))}
      </div>

      {students.data && students.data.total > students.data.rows.length ? (
        <p className="text-sm text-muted-foreground print:hidden">
          Showing {students.data.rows.length} of {students.data.total}. Filter by class to
          print the rest.
        </p>
      ) : null}
    </div>
  );
}

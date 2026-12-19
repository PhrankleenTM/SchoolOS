import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { Button } from '../../components/ui/button';
import { SchoolCrest } from '../../components/brand';
import { apiFetch } from '../../lib/api';

type Breakdown = {
  subjectId: string;
  subjectName: string;
  total: number;
  grade: string;
  remark: string;
  position: number | null;
  missing?: number;
  cbtTotal?: number;
  manualTotal?: number;
  components?: {
    assessmentTypeId: string;
    name: string;
    maxScore: number;
    score: number | null;
    source: string | null;
    taken: boolean;
  }[];
};

type Report = {
  result: {
    id: string;
    studentName: string;
    regNumber: string | null;
    className: string;
    levelName: string;
    termName: string;
    sessionName: string;
    total: string | null;
    average: string | null;
    position: number | null;
    subjectBreakdown: Breakdown[];
    teacherRemark: string | null;
    principalRemark: string | null;
    status: string;
    publishedAt: string | null;
  };
  school: { name?: string; logoUrl?: string | null; motto?: string | null };
  attendance: Record<string, number>;
};

export function ReportCardPage() {
  const { id } = useParams();
  const { data, isLoading, error } = useQuery({
    queryKey: ['report', id],
    queryFn: () => apiFetch<Report>(`/api/results/${id}/report`),
    enabled: Boolean(id),
  });

  if (isLoading) {
    return <p className="p-6 text-sm text-muted-foreground">Loading report...</p>;
  }
  if (error || !data) {
    return (
      <main className="grid min-h-screen place-items-center bg-background px-4">
        <p className="text-sm text-muted-foreground">
          This report is not available. It may be unpublished or belong to another student.
        </p>
      </main>
    );
  }

  const { result, school, attendance } = data;
  const attendanceTotal = Object.values(attendance).reduce((sum, value) => sum + value, 0);
  const present = (attendance.present ?? 0) + (attendance.late ?? 0);

  return (
    <main className="min-h-screen bg-background px-4 py-8 print:bg-white print:p-0">
      <div className="mx-auto mb-4 flex max-w-3xl justify-end print:hidden">
        <Button onClick={() => window.print()}>
          <Printer className="size-4" aria-hidden="true" />
          Print
        </Button>
      </div>

      <article className="relative isolate mx-auto max-w-3xl rounded-lg border border-border bg-card p-6 text-foreground shadow-sm print:max-w-none print:rounded-none print:border-0 print:shadow-none">
        <img
          src="/brand/print/report-card-watermark-mono.svg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 -z-10 w-[70%] max-w-md -translate-x-1/2 -translate-y-1/2"
        />
        <header className="flex items-center justify-between gap-4 border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <SchoolCrest name={school.name} logoUrl={school.logoUrl} className="size-12" />
            <div>
              <h1 className="font-heading text-2xl font-semibold">{school.name ?? 'School'}</h1>
              {school.motto ? (
                <p className="text-sm text-muted-foreground">{school.motto}</p>
              ) : null}
            </div>
          </div>
          <p className="text-right text-sm font-medium">
            Terminal Report Card
            <span className="block text-xs font-normal text-muted-foreground">
              {result.sessionName} / {result.termName} term
            </span>
          </p>
        </header>

        <section className="grid gap-2 border-b border-border py-4 text-sm sm:grid-cols-2">
          <p>
            <span className="text-muted-foreground">Student: </span>
            <strong>{result.studentName}</strong>
          </p>
          <p>
            <span className="text-muted-foreground">Reg number: </span>
            <span className="font-mono">{result.regNumber ?? '-'}</span>
          </p>
          <p>
            <span className="text-muted-foreground">Class: </span>
            {result.levelName} {result.className}
          </p>
          <p>
            <span className="text-muted-foreground">Position: </span>
            <strong>{result.position ?? '-'}</strong>
          </p>
        </section>

        <table className="mt-4 w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-muted-foreground">
              <th className="p-2 font-medium">Subject</th>
              <th className="p-2 text-right font-medium">Score</th>
              <th className="p-2 text-center font-medium">Grade</th>
              <th className="p-2 text-right font-medium">Pos</th>
              <th className="p-2 font-medium">Remark</th>
            </tr>
          </thead>
          <tbody>
            {result.subjectBreakdown.map((subject) => (
              <tr key={subject.subjectId} className="border-b border-border">
                <td className="p-2">{subject.subjectName}</td>
                <td className="p-2 text-right font-mono">{subject.total}</td>
                <td className="p-2 text-center font-medium">{subject.grade}</td>
                <td className="p-2 text-right font-mono">{subject.position ?? '-'}</td>
                <td className="p-2 text-muted-foreground">
                  {subject.remark}
                  {subject.missing ? (
                    <span className="block text-xs text-destructive">
                      {subject.missing} component(s) not recorded
                    </span>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <section className="mt-4 grid gap-2 rounded-md bg-muted p-4 text-sm sm:grid-cols-3">
          <p>
            <span className="text-muted-foreground">Total: </span>
            <strong>{result.total ?? '-'}</strong>
          </p>
          <p>
            <span className="text-muted-foreground">Average: </span>
            <strong>{result.average ?? '-'}</strong>
          </p>
          <p>
            <span className="text-muted-foreground">Attendance: </span>
            <strong>
              {attendanceTotal === 0
                ? 'No records'
                : `${present} of ${attendanceTotal} days`}
            </strong>
          </p>
        </section>

        <section className="mt-4 flex flex-col gap-3 text-sm">
          <p>
            <span className="text-muted-foreground">Class teacher's remark: </span>
            {result.teacherRemark ?? '-'}
          </p>
          <p>
            <span className="text-muted-foreground">Principal's remark: </span>
            {result.principalRemark ?? '-'}
          </p>
        </section>

        <footer className="mt-8 flex items-end justify-between gap-4 border-t border-border pt-4 text-xs text-muted-foreground">
          <span>Status: {result.status}</span>
          <span className="border-t border-border pt-1">Principal's signature</span>
        </footer>
        <img
          src="/brand/print/report-card-footer-mono.svg"
          alt=""
          aria-hidden="true"
          className="mt-6 w-full"
        />
      </article>
    </main>
  );
}

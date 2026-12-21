import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { SchoolCrest } from '../../components/brand';
import { Button } from '../../components/ui/button';
import { apiFetch } from '../../lib/api';

type Breakdown = {
  subjectName: string;
  total: number;
  grade: string;
  remark: string;
  position: number | null;
};

type TermRow = {
  id: string;
  termName: string;
  termStart: string | null;
  termEnd: string | null;
  sessionName: string;
  className: string;
  levelName: string;
  total: string | null;
  average: string | null;
  position: number | null;
  subjectBreakdown: Breakdown[];
  teacherRemark: string | null;
  principalRemark: string | null;
  status: string;
  publishedAt: string | null;
};

type Transcript = {
  student: {
    id: string;
    name: string;
    regNumber: string | null;
    className: string | null;
    levelName: string | null;
    admissionDate: string | null;
  };
  school: {
    name?: string;
    logoUrl?: string | null;
    motto?: string | null;
    address?: string | null;
    phone?: string | null;
    email?: string | null;
  };
  terms: TermRow[];
};

const day = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString('en-NG', { dateStyle: 'medium' }) : '-';

export function TranscriptPage() {
  const { id } = useParams();
  const { data, isLoading, error } = useQuery({
    queryKey: ['transcript', id],
    queryFn: () => apiFetch<Transcript>(`/api/results/transcript/${id}`),
    enabled: Boolean(id),
  });

  if (isLoading) {
    return <p className="p-6 text-sm text-muted-foreground">Loading transcript...</p>;
  }
  if (error || !data) {
    return (
      <p className="p-6 text-sm text-muted-foreground">
        This transcript is not available. You may not have access, or there are no
        published results yet.
      </p>
    );
  }

  const { student, school, terms } = data;

  return (
    <main className="min-h-screen bg-background px-4 py-8 print:bg-white print:p-0">
      <div className="mx-auto mb-4 flex max-w-3xl justify-end print:hidden">
        <Button onClick={() => window.print()}>
          <Printer className="size-4" aria-hidden="true" />
          Print
        </Button>
      </div>

      <article className="mx-auto max-w-3xl rounded-lg border border-border bg-card p-6 text-foreground shadow-sm print:max-w-none print:rounded-none print:border-0 print:shadow-none">
        <header className="flex items-center justify-between gap-4 border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <SchoolCrest name={school.name} logoUrl={school.logoUrl} className="size-14" />
            <div>
              <h1 className="font-heading text-2xl font-semibold">
                {school.name ?? 'School'}
              </h1>
              {school.motto ? (
                <p className="text-sm text-muted-foreground">{school.motto}</p>
              ) : null}
              <p className="text-xs text-muted-foreground">
                {[school.address, school.phone, school.email].filter(Boolean).join(' · ')}
              </p>
            </div>
          </div>
          <p className="text-right text-sm font-medium">
            Academic Transcript
            <span className="block text-xs font-normal text-muted-foreground">
              Printed {day(new Date().toISOString())}
            </span>
          </p>
        </header>

        <section className="grid gap-2 border-b border-border py-4 text-sm sm:grid-cols-2">
          <p>
            <span className="text-muted-foreground">Student: </span>
            <strong>{student.name}</strong>
          </p>
          <p>
            <span className="text-muted-foreground">Reg number: </span>
            <span className="font-mono">{student.regNumber ?? '-'}</span>
          </p>
          <p>
            <span className="text-muted-foreground">Current class: </span>
            {student.levelName && student.className
              ? `${student.levelName} ${student.className}`
              : 'Unassigned'}
          </p>
          <p>
            <span className="text-muted-foreground">Admitted: </span>
            {day(student.admissionDate)}
          </p>
        </section>

        {terms.length === 0 ? (
          <p className="mt-6 text-sm text-muted-foreground">
            No published results yet. A transcript is built from published terms.
          </p>
        ) : (
          terms.map((term) => (
            <section key={term.id} className="mt-6 break-inside-avoid">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-heading text-base font-semibold">
                  {term.sessionName} · {term.termName} term
                </h2>
                <p className="text-xs text-muted-foreground">
                  {term.levelName} {term.className} · {day(term.termStart)} to{' '}
                  {day(term.termEnd)}
                </p>
              </div>

              <table className="mt-2 w-full text-sm">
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
                  {term.subjectBreakdown.map((subject) => (
                    <tr key={subject.subjectName} className="border-b border-border">
                      <td className="p-2">{subject.subjectName}</td>
                      <td className="p-2 text-right font-mono">{subject.total}</td>
                      <td className="p-2 text-center font-medium">{subject.grade}</td>
                      <td className="p-2 text-right font-mono">
                        {subject.position ?? '-'}
                      </td>
                      <td className="p-2 text-muted-foreground">{subject.remark}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm">
                <p>
                  <span className="text-muted-foreground">Total: </span>
                  <strong>{term.total ?? '-'}</strong>
                </p>
                <p>
                  <span className="text-muted-foreground">Average: </span>
                  <strong>{term.average ?? '-'}</strong>
                </p>
                <p>
                  <span className="text-muted-foreground">Position: </span>
                  <strong>{term.position ?? '-'}</strong>
                </p>
              </div>

              {term.teacherRemark || term.principalRemark ? (
                <p className="mt-1 text-sm text-muted-foreground">
                  {term.teacherRemark ? `Teacher: ${term.teacherRemark}` : ''}
                  {term.teacherRemark && term.principalRemark ? ' · ' : ''}
                  {term.principalRemark ? `Principal: ${term.principalRemark}` : ''}
                </p>
              ) : null}
            </section>
          ))
        )}

        <footer className="mt-8 flex items-end justify-between gap-4 border-t border-border pt-4 text-xs text-muted-foreground">
          <span>
            {terms.length} published term{terms.length === 1 ? '' : 's'} on record
          </span>
          <span className="border-t border-border pt-1">School stamp</span>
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

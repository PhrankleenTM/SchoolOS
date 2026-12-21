import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { SchoolCrest } from '../../components/brand';
import { Button } from '../../components/ui/button';
import { apiFetch } from '../../lib/api';

type IdCard = {
  student: {
    id: string;
    name: string;
    regNumber: string | null;
    status: string;
    photoUrl: string | null;
    admissionDate: string | null;
    className: string | null;
    levelName: string | null;
  };
  school: {
    name: string;
    logoUrl: string | null;
    motto: string | null;
    address: string | null;
    phone: string | null;
  } | null;
  term: { name: string } | null;
};

const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

export function StudentIdCardPage() {
  const { id } = useParams();
  const { data, isLoading, error } = useQuery({
    queryKey: ['student-id-card', id],
    queryFn: () => apiFetch<IdCard>(`/api/students/${id}/id-card`),
    enabled: Boolean(id),
  });

  if (isLoading) {
    return <p className="p-6 text-sm text-muted-foreground">Loading ID card...</p>;
  }
  if (error || !data) {
    return (
      <p className="p-6 text-sm text-muted-foreground">
        This ID card is not available. You may not have access to this student.
      </p>
    );
  }

  const { student, school, term } = data;
  const schoolName = school?.name ?? 'School';

  return (
    <main className="min-h-screen bg-background px-4 py-8 print:bg-white print:p-0">
      <div className="mx-auto mb-4 flex max-w-3xl justify-end print:hidden">
        <Button onClick={() => window.print()}>
          <Printer className="size-4" aria-hidden="true" />
          Print
        </Button>
      </div>

      <div className="mx-auto flex max-w-3xl flex-col items-center gap-6 print:block">
        {/* Front */}
        <section className="relative flex h-[54mm] w-[85.6mm] flex-col overflow-hidden rounded-xl border border-border bg-card shadow-md print:mb-6 print:break-inside-avoid print:shadow-none">
          <div className="h-1.5 bg-gradient-to-r from-primary via-secondary to-accent" />
          <div className="flex items-center gap-2 px-3 pt-2">
            <SchoolCrest
              name={schoolName}
              logoUrl={school?.logoUrl}
              className="size-7 shrink-0"
            />
            <div className="min-w-0">
              <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-foreground">
                {schoolName}
              </p>
              <p className="truncate text-[7px] text-muted-foreground">
                {school?.motto ?? 'Student identity card'}
              </p>
            </div>
          </div>

          <div className="flex flex-1 items-center gap-3 px-3">
            <div className="grid size-[22mm] shrink-0 place-items-center overflow-hidden rounded-md border border-border bg-muted">
              {student.photoUrl ? (
                <img
                  src={student.photoUrl}
                  alt={`${student.name} photo`}
                  className="size-full object-cover"
                />
              ) : (
                <span className="font-heading text-2xl font-semibold text-primary">
                  {initials(student.name)}
                </span>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[7px] uppercase tracking-wide text-muted-foreground">
                Student
              </p>
              <p className="truncate font-heading text-sm font-semibold text-foreground">
                {student.name}
              </p>
              <p className="mt-1 font-mono text-[10px] text-foreground">
                {student.regNumber ?? 'No reg number'}
              </p>
              <p className="text-[9px] text-muted-foreground">
                {student.levelName && student.className
                  ? `${student.levelName} ${student.className}`
                  : 'Unassigned class'}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between px-3 pb-2 text-[7px] text-muted-foreground">
            <span className="capitalize">
              {term ? `${term.name} term` : 'Current term'} · {student.status}
            </span>
            <span className="font-mono tracking-wide">SchoolOS</span>
          </div>
        </section>

        {/* Back */}
        <section className="relative flex h-[54mm] w-[85.6mm] flex-col overflow-hidden rounded-xl border border-border bg-card p-3 shadow-md print:break-inside-avoid print:shadow-none">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[8px] font-semibold uppercase tracking-wide">
                {schoolName}
              </p>
              {school?.address ? (
                <p className="mt-0.5 max-w-[50mm] text-[7px] text-muted-foreground">
                  {school.address}
                </p>
              ) : null}
              {school?.phone ? (
                <p className="text-[7px] text-muted-foreground">{school.phone}</p>
              ) : null}
            </div>
            <SchoolCrest
              name={schoolName}
              logoUrl={school?.logoUrl}
              className="size-6 shrink-0"
            />
          </div>

          <p className="mt-2 text-[7px] leading-snug text-muted-foreground">
            This card certifies that the bearer is a student of {schoolName}. It is the
            property of the school and must be surrendered on request or on leaving.
          </p>

          <p className="mt-1 text-[7px] leading-snug text-muted-foreground">
            If found, please return it to the school office. Not a payment card.
          </p>

          <div className="mt-auto flex items-end justify-between gap-2">
            <div>
              <p className="font-mono text-[9px] tracking-[0.2em]">
                {student.regNumber ?? 'NO-REG'}
              </p>
              <p className="mt-1 w-24 border-t border-border text-[6px] text-muted-foreground">
                Principal's signature
              </p>
            </div>
            <p className="text-right text-[6px] text-muted-foreground">
              Powered by
              <br />
              <span className="font-semibold text-foreground">SchoolOS</span>
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}

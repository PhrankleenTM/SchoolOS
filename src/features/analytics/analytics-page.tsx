import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { apiFetch } from '../../lib/api';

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

type Term = { id: string; name: string; isCurrent: boolean };

const naira = (kobo: number) =>
  `₦${(kobo / 100).toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-2 font-heading text-xl font-semibold">{value}</p>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function AnalyticsPage() {
  const [termId, setTermId] = useState('');

  const terms = useQuery({
    queryKey: ['terms'],
    queryFn: () => apiFetch<Term[]>('/api/academics/terms'),
  });
  const overview = useQuery({
    queryKey: ['analytics-overview', termId],
    queryFn: () =>
      apiFetch<Overview>(
        `/api/analytics/overview${termId ? `?termId=${termId}` : ''}`,
      ),
  });

  const data = overview.data;
  const enrollment = (data?.enrollment ?? []).map((row) => ({
    name: row.levelName ?? 'Unassigned',
    students: Number(row.students),
  }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold">Analytics</h1>
          <p className="text-muted-foreground">
            Enrollment, attendance, fees and results at a glance
            {data?.term ? ` (${data.term.name} term)` : ''}.
          </p>
        </div>
        <select
          aria-label="Analytics term"
          className="h-11 rounded-md border border-border bg-card px-3 text-sm"
          value={termId}
          onChange={(event) => setTermId(event.target.value)}
        >
          <option value="">Current term</option>
          {(terms.data ?? []).map((term) => (
            <option key={term.id} value={term.id}>
              {term.name.charAt(0).toUpperCase() + term.name.slice(1)}
              {term.isCurrent ? ' (current)' : ''}
            </option>
          ))}
        </select>
      </div>

      {overview.error ? (
        <p role="alert" className="text-sm text-destructive">
          Could not load the analytics.
        </p>
      ) : null}

      <div className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Students" value={String(data?.students ?? '...')} />
        <Stat label="Staff" value={String(data?.staff ?? '...')} />
        <Stat
          label="Attendance"
          value={data?.attendance.rate === null ? 'No data' : `${data?.attendance.rate ?? '...'}%`}
          hint={data ? `${data.attendance.present} present of ${data.attendance.total}` : undefined}
        />
        <Stat
          label="Fee collection"
          value={
            data?.fees.collectionRate === null ? 'No data' : `${data?.fees.collectionRate ?? '...'}%`
          }
          hint={data ? `${naira(data.fees.collected)} of ${naira(data.fees.expected)}` : undefined}
        />
        <Stat
          label="Average result"
          value={data?.results.average === null ? 'No data' : String(data?.results.average ?? '...')}
          hint={data ? `${data.results.published} of ${data.results.count} published` : undefined}
        />
        <Stat
          label="Outstanding fees"
          value={naira(data?.fees.outstanding ?? 0)}
        />
        <Stat
          label="CBT exams"
          value={String(data?.cbt.exams ?? '...')}
          hint={data ? `${data.cbt.submitted} submitted attempts` : undefined}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Enrollment by class</CardTitle>
        </CardHeader>
        <CardContent className="h-72">
          {enrollment.length === 0 ? (
            <p className="text-sm text-muted-foreground">No students yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={enrollment}>
                <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} />
                <Tooltip cursor={{ fill: 'transparent' }} />
                <Bar dataKey="students" fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

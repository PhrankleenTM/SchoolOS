import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, CardContent } from '../../components/ui/card';
import { PortalBack } from '../../components/portal-back';
import { apiFetch } from '../../lib/api';
import { usePortalContext } from '../../lib/portal';

type MyResult = {
  id: string;
  total: string | null;
  average: string | null;
  position: number | null;
  status: string;
  termName: string;
  sessionName: string;
  publishedAt: string | null;
};

export function PortalResultsPage() {
  const { studentId, activeChild } = usePortalContext();
  const { data, isLoading } = useQuery({
    queryKey: ['my-results', studentId],
    queryFn: () =>
      apiFetch<{ results: MyResult[] }>(
        `/api/results/me${studentId ? `?studentId=${studentId}` : ''}`,
      ),
    enabled: Boolean(studentId),
  });

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Loading...</p>;
  }

  const rows = data?.results ?? [];

  return (
    <div className="flex flex-col gap-4">
      <PortalBack />
      <h1 className="font-heading text-xl font-semibold">
        {activeChild?.isSelf
          ? 'My results'
          : `${activeChild?.name ?? 'Student'} — results`}
      </h1>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            No published results yet.
          </CardContent>
        </Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((row) => (
            <li key={row.id}>
              <Link
                to={`/results/${row.id}/report`}
                className="flex min-h-16 items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 shadow-sm hover:bg-muted"
              >
                <span>
                  <span className="block font-medium capitalize">
                    {row.termName} term
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {row.sessionName} · total {row.total ?? '-'} · position {row.position ?? '-'}
                  </span>
                </span>
                <ChevronRight className="size-5 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

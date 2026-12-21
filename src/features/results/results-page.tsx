import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calculator, CheckCircle2, FileText, Pencil } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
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
import { hasAnyRole, useConfig, useSession } from '../../lib/session';

type ClassRow = { id: string; name: string; levelName: string };
type TermRow = { id: string; name: string; isCurrent: boolean };
type ResultRow = {
  id: string;
  name: string;
  regNumber: string | null;
  total: string | null;
  average: string | null;
  position: number | null;
  status: string;
  incomplete: boolean;
  publishedAt: string | null;
  teacherRemark: string | null;
  principalRemark: string | null;
};

type RemarkRow = {
  id: string;
  scope: string;
  minAverage: number;
  maxAverage: number;
  remark: string;
};

export function ResultsPage() {
  const { data: session } = useSession();
  const { data: config } = useConfig();
  const queryClient = useQueryClient();
  const [classId, setClassId] = useState('');
  const [termId, setTermId] = useState('');
  const [includeIncomplete, setIncludeIncomplete] = useState(false);
  const [editing, setEditing] = useState<ResultRow | null>(null);
  const [remarkDraft, setRemarkDraft] = useState({
    teacherRemark: '',
    principalRemark: '',
  });

  const classes = useQuery({
    queryKey: ['classes'],
    queryFn: () => apiFetch<ClassRow[]>('/api/academics/classes'),
  });
  const terms = useQuery({
    queryKey: ['terms'],
    queryFn: () => apiFetch<TermRow[]>('/api/academics/terms'),
  });
  const remarkBank = useQuery({
    queryKey: ['remark-bank'],
    queryFn: () => apiFetch<RemarkRow[]>('/api/remarks'),
  });

  const effectiveTermId =
    termId || terms.data?.find((term) => term.isCurrent)?.id || terms.data?.[0]?.id || '';
  const ready = Boolean(classId && effectiveTermId);

  const results = useQuery({
    queryKey: ['results', classId, effectiveTermId],
    queryFn: () =>
      apiFetch<ResultRow[]>(`/api/results?classId=${classId}&termId=${effectiveTermId}`),
    enabled: ready,
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['results', classId, effectiveTermId] });
  };

  const compute = useMutation({
    mutationFn: () =>
      apiFetch<{ computed: number; skipped: number; incomplete: number }>(
        '/api/results/compute',
        {
          method: 'POST',
          body: JSON.stringify({ classId, termId: effectiveTermId }),
        },
      ),
    onSuccess: refresh,
  });

  const publish = useMutation({
    mutationFn: () =>
      apiFetch<{ published: number; withheld: number; skippedIncomplete: number }>(
        '/api/results/publish',
        {
          method: 'POST',
          body: JSON.stringify({ classId, termId: effectiveTermId, includeIncomplete }),
        },
      ),
    onSuccess: refresh,
  });

  const saveRemarks = useMutation({
    mutationFn: () =>
      apiFetch(`/api/results/${editing?.id}`, {
        method: 'PATCH',
        body: JSON.stringify(remarkDraft),
      }),
    onSuccess: () => {
      setEditing(null);
      refresh();
    },
  });

  const canCompute = hasAnyRole(session?.user, ['school_admin', 'exam_officer']);
  const canPublish = hasAnyRole(session?.user, ['school_admin']);
  const error = compute.error ?? publish.error;
  const rows = results.data ?? [];
  const publishedCount = rows.filter((row) => row.status === 'published').length;
  const incompleteCount = rows.filter((row) => row.incomplete).length;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Results</h1>
        <p className="text-muted-foreground">
          Compute, review and publish term report cards.
        </p>
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-end gap-3 pt-6">
          <select
            aria-label="Class"
            className="h-11 rounded-md border border-border bg-card px-3 text-sm"
            value={classId}
            onChange={(event) => setClassId(event.target.value)}
          >
            <option value="">Select class</option>
            {(classes.data ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.levelName} {row.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Term"
            className="h-11 rounded-md border border-border bg-card px-3 text-sm"
            value={effectiveTermId}
            onChange={(event) => setTermId(event.target.value)}
          >
            <option value="">Select term</option>
            {(terms.data ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.name.charAt(0).toUpperCase() + row.name.slice(1)}
                {row.isCurrent ? ' (current)' : ''}
              </option>
            ))}
          </select>
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => compute.mutate()}
              disabled={!ready || !canCompute} loading={compute.isPending}
            >
              <Calculator className="size-4" aria-hidden="true" />
              {compute.isPending ? 'Computing...' : 'Compute results'}
            </Button>
            <Button
              variant="secondary"
              onClick={() => publish.mutate()}
              disabled={!ready || !canPublish || rows.length === 0} loading={publish.isPending}
            >
              <CheckCircle2 className="size-4" aria-hidden="true" />
              {publish.isPending ? 'Publishing...' : 'Publish all'}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                window.location.href = `/api/results/export?classId=${classId}&termId=${effectiveTermId}`;
              }}
              disabled={!ready || rows.length === 0}
            >
              <FileText className="size-4" aria-hidden="true" />
              Export CSV
            </Button>
            <Button
              variant="secondary"
              title="WAEC/NECO-style candidate sheet; confirm the official template"
              onClick={() => {
                window.location.href = `/api/results/export/exam-body?classId=${classId}&termId=${effectiveTermId}`;
              }}
              disabled={!ready || rows.length === 0}
            >
              <FileText className="size-4" aria-hidden="true" />
              Exam body CSV
            </Button>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={includeIncomplete}
                onChange={(event) => setIncludeIncomplete(event.target.checked)}
              />
              Include incomplete
            </label>
          </div>
        </CardContent>
      </Card>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error instanceof ApiError ? error.message : 'Something went wrong'}
        </p>
      ) : null}

      {!ready ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Select a class and term to see results.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="flex flex-col gap-4 pt-6">
            <p className="text-sm text-muted-foreground">
              {rows.length} results, {publishedCount} published, {incompleteCount} incomplete.
              {compute.data
                ? ` Last compute: ${compute.data.computed} computed, ${compute.data.skipped} skipped, ${compute.data.incomplete} incomplete.`
                : ''}
              {publish.data
                ? ` Last publish: ${publish.data.published} published, ${publish.data.withheld} withheld, ${publish.data.skippedIncomplete} incomplete skipped.`
                : ''}
            </p>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Pos</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>Total</TableHead>
                  <TableHead>Average</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Report</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground">
                      No results yet. Compute them first.
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-mono">{row.position ?? '-'}</TableCell>
                      <TableCell>
                        <p className="font-medium">{row.name}</p>
                        <p className="font-mono text-xs text-muted-foreground">
                          {row.regNumber ?? 'No reg number'}
                        </p>
                      </TableCell>
                      <TableCell>{row.total ?? '-'}</TableCell>
                      <TableCell>{row.average ?? '-'}</TableCell>
                      <TableCell>
                        <span
                          className={
                            row.status === 'published'
                              ? 'rounded-full bg-primary/10 px-2 py-1 text-xs font-medium text-primary'
                              : 'rounded-full bg-muted px-2 py-1 text-xs font-medium text-muted-foreground'
                          }
                        >
                          {row.status}
                        </span>
                        {row.incomplete ? (
                          <span className="ml-1 rounded-full bg-destructive/10 px-2 py-1 text-xs font-medium text-destructive">
                            incomplete
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            onClick={() => {
                              setEditing(row);
                              setRemarkDraft({
                                teacherRemark: row.teacherRemark ?? '',
                                principalRemark: row.principalRemark ?? '',
                              });
                            }}
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                            Remarks
                          </Button>
                          {config?.features?.report_cards === false ? (
                            <span className="text-xs text-muted-foreground">Off</span>
                          ) : (
                            <Link
                              to={`/results/${row.id}/report`}
                              className="inline-flex h-11 items-center gap-2 rounded-md px-3 text-sm font-medium text-primary hover:bg-muted"
                            >
                              <FileText className="size-4" aria-hidden="true" />
                              View
                            </Link>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>

            {editing ? (
              <form
                className="flex flex-col gap-3 rounded-md border border-border p-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  saveRemarks.mutate();
                }}
              >
                <p className="font-medium">Remarks for {editing.name}</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium" htmlFor="teacher-remark">
                      Class teacher's remark
                    </label>
                    <Input
                      id="teacher-remark"
                      list="teacher-remark-options"
                      value={remarkDraft.teacherRemark}
                      onChange={(event) =>
                        setRemarkDraft({ ...remarkDraft, teacherRemark: event.target.value })
                      }
                    />
                    <datalist id="teacher-remark-options">
                      {(remarkBank.data ?? [])
                        .filter(
                          (row) =>
                            row.scope === 'teacher' &&
                            Number(editing.average ?? 0) >= row.minAverage &&
                            Number(editing.average ?? 0) <= row.maxAverage,
                        )
                        .map((row) => (
                          <option key={row.id} value={row.remark} />
                        ))}
                    </datalist>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium" htmlFor="principal-remark">
                      Principal's remark
                    </label>
                    <Input
                      id="principal-remark"
                      list="principal-remark-options"
                      value={remarkDraft.principalRemark}
                      onChange={(event) =>
                        setRemarkDraft({ ...remarkDraft, principalRemark: event.target.value })
                      }
                    />
                    <datalist id="principal-remark-options">
                      {(remarkBank.data ?? [])
                        .filter(
                          (row) =>
                            row.scope === 'principal' &&
                            Number(editing.average ?? 0) >= row.minAverage &&
                            Number(editing.average ?? 0) <= row.maxAverage,
                        )
                        .map((row) => (
                          <option key={row.id} value={row.remark} />
                        ))}
                    </datalist>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" loading={saveRemarks.isPending}>
                    Save remarks
                  </Button>
                  <Button variant="ghost" type="button" onClick={() => setEditing(null)}>
                    Cancel
                  </Button>
                </div>
                {saveRemarks.error ? (
                  <p role="alert" className="text-sm text-destructive">
                    {saveRemarks.error instanceof ApiError
                      ? saveRemarks.error.message
                      : 'Could not save the remarks'}
                  </p>
                ) : null}
              </form>
            ) : null}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

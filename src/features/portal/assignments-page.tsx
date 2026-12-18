import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { PortalBack } from '../../components/portal-back';
import { apiFetch } from '../../lib/api';
import { usePortalContext } from '../../lib/portal';
import { useState } from 'react';

type AssignmentRow = {
  id: string;
  title: string;
  instructions: string | null;
  dueAt: string | null;
  maxScore: number | null;
  subjectName: string;
  termName: string;
  submittedAt: string | null;
  content: string | null;
  score: string | null;
  feedback: string | null;
  gradedAt: string | null;
};

type Response = { assignments: AssignmentRow[] };

const day = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString('en-NG', { dateStyle: 'medium' }) : '-';

export function PortalAssignmentsPage() {
  const { studentId, activeChild } = usePortalContext();
  const queryClient = useQueryClient();
  const [contents, setContents] = useState<Record<string, string>>({});

  const assignments = useQuery({
    queryKey: ['my-assignments', studentId],
    queryFn: () =>
      apiFetch<Response>(
        `/api/assignments/me${studentId ? `?studentId=${studentId}` : ''}`,
      ),
    enabled: Boolean(studentId),
  });

  const submit = useMutation({
    mutationFn: ({ id, content }: { id: string; content: string }) =>
      apiFetch(`/api/assignments/${id}/submit`, {
        method: 'POST',
        body: JSON.stringify({ content }),
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['my-assignments', studentId] }),
  });

  const rows = assignments.data?.assignments ?? [];
  const canSubmit = activeChild?.isSelf === true;

  return (
    <div className="flex flex-col gap-4">
      <PortalBack />
      <h1 className="font-heading text-xl font-semibold">
        {activeChild?.isSelf ? 'My assignments' : `${activeChild?.name ?? 'Student'} — assignments`}
      </h1>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            No assignments right now.
          </CardContent>
        </Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((row) => {
            const graded = Boolean(row.gradedAt);
            const content = contents[row.id] ?? row.content ?? '';
            return (
              <li key={row.id}>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">{row.title}</CardTitle>
                    <p className="text-xs text-muted-foreground">
                      {row.subjectName} · due {day(row.dueAt)}
                      {row.maxScore ? ` · max ${row.maxScore}` : ''}
                    </p>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-3 text-sm">
                    {row.instructions ? (
                      <p className="text-muted-foreground">{row.instructions}</p>
                    ) : null}

                    {graded ? (
                      <div className="rounded-md bg-muted px-3 py-2">
                        <p className="font-medium">
                          Graded: {row.score ?? '-'}
                          {row.maxScore ? ` / ${row.maxScore}` : ''}
                        </p>
                        {row.feedback ? (
                          <p className="text-muted-foreground">{row.feedback}</p>
                        ) : null}
                      </div>
                    ) : row.submittedAt ? (
                      <p className="text-xs text-muted-foreground">
                        Submitted {day(row.submittedAt)}. You can update it until it is graded.
                      </p>
                    ) : (
                      <p className="text-xs text-muted-foreground">Not submitted yet.</p>
                    )}

                    {canSubmit && !graded ? (
                      <>
                        <label
                          className="text-sm font-medium"
                          htmlFor={`assignment-${row.id}`}
                        >
                          Your answer
                        </label>
                        <textarea
                          id={`assignment-${row.id}`}
                          className="min-h-28 w-full rounded-md border border-border bg-card p-3 text-sm"
                          value={content}
                          onChange={(event) =>
                            setContents((current) => ({
                              ...current,
                              [row.id]: event.target.value,
                            }))
                          }
                        />
                        <Button
                          onClick={() =>
                            submit.mutate({ id: row.id, content: content.trim() })
                          }
                          disabled={!content.trim()} loading={submit.isPending}
                        >
                          {row.submittedAt ? 'Update submission' : 'Submit'}
                        </Button>
                      </>
                    ) : row.content ? (
                      <p className="rounded-md border border-border p-2 text-muted-foreground">
                        {row.content}
                      </p>
                    ) : null}
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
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

type ClassRow = { id: string; name: string; levelName: string };
type Subject = { id: string; name: string };
type Term = { id: string; name: string; isCurrent: boolean };

type Assignment = {
  id: string;
  title: string;
  instructions: string | null;
  dueAt: string | null;
  maxScore: number | null;
  createdAt: string;
  classId: string;
  termId: string;
  className: string;
  levelName: string;
  subjectName: string;
  termName: string;
  submissions: number;
  graded: number;
  caTypeId: string | null;
  caTypeName: string | null;
  caMaxScore: number | null;
};

type AssessmentType = {
  id: string;
  name: string;
  maxScore: number;
  isExam: boolean;
  classId?: string | null;
  termId?: string | null;
};

type Submission = {
  id: string;
  content: string | null;
  submittedAt: string;
  score: string | null;
  feedback: string | null;
  gradedAt: string | null;
};

type Submissions = {
  assignment: {
    id: string;
    title: string;
    className: string;
    levelName: string;
    subjectName: string;
    maxScore: number | null;
  };
  rows: {
    studentId: string;
    name: string;
    regNumber: string | null;
    submission: Submission | null;
  }[];
};

const day = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString('en-NG', { dateStyle: 'medium' }) : '-';

export function AssignmentsPage() {
  const queryClient = useQueryClient();
  const [classId, setClassId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [termId, setTermId] = useState('');
  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [maxScore, setMaxScore] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [grades, setGrades] = useState<Record<string, { score: string; feedback: string }>>({});
  const [caWeights, setCaWeights] = useState<Record<string, string>>({});

  const classes = useQuery({
    queryKey: ['classes'],
    queryFn: () => apiFetch<ClassRow[]>('/api/academics/classes'),
  });
  const subjects = useQuery({
    queryKey: ['subjects'],
    queryFn: () => apiFetch<Subject[]>('/api/academics/subjects'),
  });
  const terms = useQuery({
    queryKey: ['terms'],
    queryFn: () => apiFetch<Term[]>('/api/academics/terms'),
  });
  const assessmentTypes = useQuery({
    queryKey: ['assessment-types'],
    queryFn: () => apiFetch<AssessmentType[]>('/api/assessments/types'),
  });
  const caTotalFor = (classId: string, termId: string) =>
    (assessmentTypes.data ?? [])
      .filter((type) => !type.isExam && type.classId === classId && type.termId === termId)
      .reduce((sum, type) => sum + type.maxScore, 0);

  const effectiveTermId =
    termId || terms.data?.find((term) => term.isCurrent)?.id || terms.data?.[0]?.id || '';

  const assignments = useQuery({
    queryKey: ['assignments', classId, effectiveTermId],
    queryFn: () => {
      const params = new URLSearchParams();
      if (classId) params.set('classId', classId);
      if (effectiveTermId) params.set('termId', effectiveTermId);
      return apiFetch<Assignment[]>(`/api/assignments?${params.toString()}`);
    },
    enabled: Boolean(effectiveTermId),
  });

  const submissions = useQuery({
    queryKey: ['assignment-submissions', openId],
    queryFn: () => apiFetch<Submissions>(`/api/assignments/${openId}/submissions`),
    enabled: Boolean(openId),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['assignments'] });
    queryClient.invalidateQueries({ queryKey: ['assignment-submissions'] });
  };

  const create = useMutation({
    mutationFn: () =>
      apiFetch('/api/assignments', {
        method: 'POST',
        body: JSON.stringify({
          classId,
          subjectId,
          termId: effectiveTermId,
          title,
          ...(instructions ? { instructions } : {}),
          ...(dueAt ? { dueAt } : {}),
          ...(maxScore ? { maxScore: Number(maxScore) } : {}),
        }),
      }),
    onSuccess: () => {
      setTitle('');
      setInstructions('');
      setDueAt('');
      setMaxScore('');
      refresh();
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/assignments/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  const grade = useMutation({
    mutationFn: ({
      id,
      score,
      feedback,
    }: {
      id: string;
      score: number;
      feedback: string;
    }) =>
      apiFetch(`/api/assignments/submissions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ score, ...(feedback ? { feedback } : {}) }),
      }),
    onSuccess: refresh,
  });

  const postCa = useMutation({
    mutationFn: ({ id, weight }: { id: string; weight: number }) =>
      apiFetch(`/api/assignments/${id}/post-ca`, {
        method: 'POST',
        body: JSON.stringify({ weight }),
      }),
    onSuccess: () => {
      refresh();
      queryClient.invalidateQueries({ queryKey: ['assessment-types'] });
      queryClient.invalidateQueries({ queryKey: ['score-grid'] });
    },
  });

  const rows = assignments.data ?? [];
  const detail = submissions.data;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Assignments</h1>
        <p className="text-muted-foreground">
          Homework and coursework with submissions and grading.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>New assignment</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              create.mutate();
            }}
          >
            <select
              aria-label="Assignment class"
              className="h-11 rounded-md border border-border bg-card px-3 text-sm"
              value={classId}
              onChange={(event) => setClassId(event.target.value)}
              required
            >
              <option value="">Select class</option>
              {(classes.data ?? []).map((row) => (
                <option key={row.id} value={row.id}>
                  {row.levelName} {row.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Assignment subject"
              className="h-11 rounded-md border border-border bg-card px-3 text-sm"
              value={subjectId}
              onChange={(event) => setSubjectId(event.target.value)}
              required
            >
              <option value="">Select subject</option>
              {(subjects.data ?? []).map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Assignment term"
              className="h-11 rounded-md border border-border bg-card px-3 text-sm"
              value={effectiveTermId}
              onChange={(event) => setTermId(event.target.value)}
            >
              {(terms.data ?? []).map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name.charAt(0).toUpperCase() + row.name.slice(1)}
                  {row.isCurrent ? ' (current)' : ''}
                </option>
              ))}
            </select>
            <Input
              aria-label="Assignment title"
              placeholder="Title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
            />
            <div className="flex gap-2">
              <Input
                aria-label="Due date"
                type="datetime-local"
                value={dueAt}
                onChange={(event) => setDueAt(event.target.value)}
              />
              <Input
                aria-label="Maximum score"
                type="number"
                min={1}
                placeholder="Max score"
                className="w-32"
                value={maxScore}
                onChange={(event) => setMaxScore(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label className="text-sm font-medium" htmlFor="assignment-instructions">
                Instructions
              </label>
              <textarea
                id="assignment-instructions"
                className="min-h-24 w-full rounded-md border border-border bg-card p-3 text-sm"
                value={instructions}
                onChange={(event) => setInstructions(event.target.value)}
              />
            </div>
            <div className="flex items-center gap-2 sm:col-span-2">
              <Button
                type="submit"
                disabled={!classId || !subjectId || !title || !effectiveTermId} loading={create.isPending}
              >
                <Plus className="size-4" aria-hidden="true" />
                {create.isPending ? 'Creating...' : 'Create assignment'}
              </Button>
              {create.error ? (
                <p role="alert" className="text-sm text-destructive">
                  {create.error instanceof ApiError ? create.error.message : 'Could not create'}
                </p>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Assignments</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No assignments for this term.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {rows.map((row) => (
                <li key={row.id} className="rounded-md border border-border p-3 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">{row.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {row.levelName} {row.className} · {row.subjectName} · due {day(row.dueAt)} ·{' '}
                        {row.submissions} submitted, {row.graded} graded
                      </p>
                    </div>
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        onClick={() => setOpenId(openId === row.id ? null : row.id)}
                      >
                        Submissions
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete ${row.title}`}
                        onClick={() => remove.mutate(row.id)}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>

                  {openId === row.id && detail ? (
                    <div className="mt-3 border-t border-border pt-3">
                      <div className="mb-3 flex flex-wrap items-end gap-2">
                        <div className="flex flex-col gap-1">
                          <label
                            className="text-xs font-medium"
                            htmlFor={`ca-weight-${row.id}`}
                          >
                            CA weight
                          </label>
                          <Input
                            id={`ca-weight-${row.id}`}
                            type="number"
                            min={1}
                            max={40}
                            className="w-24"
                            value={
                              caWeights[row.id] ??
                              (row.caMaxScore !== null ? String(row.caMaxScore) : '')
                            }
                            onChange={(event) =>
                              setCaWeights((current) => ({
                                ...current,
                                [row.id]: event.target.value,
                              }))
                            }
                          />
                        </div>
                        <Button
                          variant="secondary"
                          disabled={
                            row.graded === 0 ||
                            row.maxScore === null ||
                            !Number(caWeights[row.id] ?? row.caMaxScore ?? 0)
                          }
                          loading={postCa.isPending}
                          onClick={() =>
                            postCa.mutate({
                              id: row.id,
                              weight: Number(caWeights[row.id] ?? row.caMaxScore ?? 0),
                            })
                          }
                        >
                          {row.caTypeId ? `Update ${row.caTypeName}` : 'Post to CA'}
                        </Button>
                        <p className="text-xs text-muted-foreground">
                          CA used in this class and term: {caTotalFor(row.classId, row.termId)}{' '}
                          of 40.
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {row.maxScore === null
                            ? 'Set a maximum score on the assignment first.'
                            : row.graded === 0
                              ? 'Grade at least one submission first.'
                              : row.caTypeId
                                ? `Already posted as ${row.caTypeName} (${row.caMaxScore} pts).`
                                : 'Creates a new CA component from the graded scores.'}
                        </p>
                        {postCa.error ? (
                          <p role="alert" className="w-full text-sm text-destructive">
                            {postCa.error instanceof ApiError
                              ? postCa.error.message
                              : 'Could not post to CA'}
                          </p>
                        ) : null}
                      </div>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Student</TableHead>
                            <TableHead>Submitted</TableHead>
                            <TableHead>Score</TableHead>
                            <TableHead>Feedback</TableHead>
                            <TableHead />
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {detail.rows.map((entry) => {
                            const submission = entry.submission;
                            const draft = submission
                              ? (grades[submission.id] ?? {
                                  score: submission.score ?? '',
                                  feedback: submission.feedback ?? '',
                                })
                              : null;
                            return (
                              <TableRow key={entry.studentId}>
                                <TableCell>
                                  <p className="font-medium">{entry.name}</p>
                                  <p className="font-mono text-xs text-muted-foreground">
                                    {entry.regNumber ?? 'No reg number'}
                                  </p>
                                </TableCell>
                                <TableCell>
                                  {submission ? day(submission.submittedAt) : 'Not submitted'}
                                </TableCell>
                                <TableCell>
                                  {submission && draft ? (
                                    <Input
                                      aria-label={`Score for ${entry.name}`}
                                      type="number"
                                      min={0}
                                      max={detail.assignment.maxScore ?? undefined}
                                      className="w-24"
                                      value={draft.score}
                                      onChange={(event) =>
                                        setGrades((current) => ({
                                          ...current,
                                          [submission.id]: {
                                            ...draft,
                                            score: event.target.value,
                                          },
                                        }))
                                      }
                                    />
                                  ) : (
                                    '-'
                                  )}
                                </TableCell>
                                <TableCell>
                                  {submission && draft ? (
                                    <Input
                                      aria-label={`Feedback for ${entry.name}`}
                                      value={draft.feedback}
                                      onChange={(event) =>
                                        setGrades((current) => ({
                                          ...current,
                                          [submission.id]: {
                                            ...draft,
                                            feedback: event.target.value,
                                          },
                                        }))
                                      }
                                    />
                                  ) : (
                                    '-'
                                  )}
                                </TableCell>
                                <TableCell className="text-right">
                                  {submission && draft ? (
                                    <Button
                                      variant="secondary"
                                      disabled={draft.score === ''} loading={grade.isPending}
                                      onClick={() =>
                                        grade.mutate({
                                          id: submission.id,
                                          score: Number(draft.score),
                                          feedback: draft.feedback,
                                        })
                                      }
                                    >
                                      Save
                                    </Button>
                                  ) : null}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                      {grade.error ? (
                        <p role="alert" className="mt-2 text-sm text-destructive">
                          {grade.error instanceof ApiError
                            ? grade.error.message
                            : 'Could not save the grade'}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

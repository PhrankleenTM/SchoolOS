import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, Save, Trash2, Unlock } from 'lucide-react';
import { useMemo, useState, type KeyboardEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { ApiError, apiFetch } from '../../lib/api';
import { cn } from '../../lib/cn';
import { hasAnyRole, effectiveRoles, useSession } from '../../lib/session';
import { isTeacherScoped } from '../../lib/roles';

type TypeRow = {
  id: string;
  name: string;
  maxScore: number;
  isExam: boolean;
  assignmentId?: string | null;
  classId?: string | null;
  termId?: string | null;
};
type GridRow = {
  studentId: string;
  name: string;
  regNumber: string | null;
  scores: Record<string, { score: string; locked: boolean; source: string }>;
};
type Grid = { types: TypeRow[]; locked: boolean; lockedAt: string | null; rows: GridRow[] };
type ClassRow = { id: string; name: string; levelName: string };
type SubjectRow = { id: string; name: string; code: string };
type TermRow = { id: string; name: string; isCurrent: boolean };
type AssignmentRow = {
  id: string;
  classId: string;
  className: string;
  levelName: string;
  subjectId: string;
  subjectName: string;
  termId: string;
  termName: string;
  termIsCurrent: boolean;
};

export function AssessmentsPage() {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();

  const [classId, setClassId] = useState(() => params.get('classId') ?? '');
  const [subjectId, setSubjectId] = useState(() => params.get('subjectId') ?? '');
  const [termId, setTermId] = useState(() => params.get('termId') ?? '');
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [caName, setCaName] = useState('');
  const [caMax, setCaMax] = useState('');
  const [confirmingCaId, setConfirmingCaId] = useState<string | null>(null);
  const scoped = isTeacherScoped(effectiveRoles(session?.user));

  const classes = useQuery({
    queryKey: ['classes'],
    queryFn: () => apiFetch<ClassRow[]>('/api/academics/classes'),
  });
  const subjects = useQuery({
    queryKey: ['subjects'],
    queryFn: () => apiFetch<SubjectRow[]>('/api/academics/subjects'),
  });
  const terms = useQuery({
    queryKey: ['terms'],
    queryFn: () => apiFetch<TermRow[]>('/api/academics/terms'),
  });
  const myAssignments = useQuery({
    queryKey: ['my-assignments'],
    queryFn: () => apiFetch<AssignmentRow[]>('/api/assessments/my-assignments'),
    enabled: scoped,
  });
  const assessmentTypes = useQuery({
    queryKey: ['assessment-types'],
    queryFn: () => apiFetch<TypeRow[]>('/api/assessments/types'),
  });
  const caTypes = (assessmentTypes.data ?? []).filter(
    (type) =>
      !type.isExam && type.classId === classId && type.termId === effectiveTermId,
  );
  const caTotal = caTypes.reduce((sum, type) => sum + type.maxScore, 0);

  // A teacher lands on a term they actually have assignments in.
  const defaultTermId = scoped
    ? (myAssignments.data?.find((row) => row.termIsCurrent)?.termId ??
      myAssignments.data?.[0]?.termId ??
      '')
    : '';
  const effectiveTermId =
    termId ||
    defaultTermId ||
    terms.data?.find((term) => term.isCurrent)?.id ||
    terms.data?.[0]?.id ||
    '';

  const subjectOptions: SubjectRow[] = scoped
    ? [
        ...new Map(
          (myAssignments.data ?? [])
            .filter(
              (row) =>
                (!classId || row.classId === classId) &&
                (!effectiveTermId || row.termId === effectiveTermId),
            )
            .map((row) => [
              row.subjectId,
              { id: row.subjectId, name: row.subjectName, code: '' },
            ]),
        ).values(),
      ]
    : (subjects.data ?? []);

  // A teacher can only open a subject they are assigned to for this class and
  // term. Derive it instead of keeping an invalid selection in state.
  const activeSubjectId =
    scoped && myAssignments.isSuccess && !subjectOptions.some((row) => row.id === subjectId)
      ? ''
      : subjectId;
  const ready = Boolean(classId && activeSubjectId && effectiveTermId);

  const grid = useQuery({
    queryKey: ['score-grid', classId, activeSubjectId, effectiveTermId],
    queryFn: () =>
      apiFetch<Grid>(
        `/api/assessments/scores?classId=${classId}&subjectId=${activeSubjectId}&termId=${effectiveTermId}`,
      ),
    enabled: ready,
  });

  const serverScores = useMemo(() => {
    const map: Record<string, string> = {};
    for (const row of grid.data?.rows ?? []) {
      for (const [typeId, entry] of Object.entries(row.scores)) {
        map[`${row.studentId}:${typeId}`] = entry.score;
      }
    }
    return map;
  }, [grid.data]);

  const valueFor = (studentId: string, typeId: string): string => {
    const key = `${studentId}:${typeId}`;
    return edits[key] !== undefined ? edits[key] : (serverScores[key] ?? '');
  };

  const isLocked = grid.data?.locked ?? false;
  const canUnlock = hasAnyRole(session?.user, ['school_admin', 'exam_officer']);
  const canOverride = hasAnyRole(session?.user, [
    'super_admin',
    'school_admin',
    'principal',
    'vice_principal',
  ]);

  const save = useMutation({
    mutationFn: () => {
      const entries = (grid.data?.rows ?? []).flatMap((row) =>
        (grid.data?.types ?? [])
          .filter((type) => canOverride || row.scores[type.id]?.source !== 'cbt')
          .map((type) => ({
            studentId: row.studentId,
            assessmentTypeId: type.id,
            raw: valueFor(row.studentId, type.id),
          }))
          .filter((entry) => entry.raw !== '')
          .map((entry) => ({
            studentId: entry.studentId,
            assessmentTypeId: entry.assessmentTypeId,
            score: Number(entry.raw),
          })),
      );
      return apiFetch<{ saved: number }>('/api/assessments/scores', {
        method: 'POST',
        body: JSON.stringify({ classId, subjectId: activeSubjectId, termId: effectiveTermId, entries }),
      });
    },
    onSuccess: () => {
      setEdits({});
      queryClient.invalidateQueries({ queryKey: ['score-grid', classId, activeSubjectId, effectiveTermId] });
    },
  });

  const lock = useMutation({
    mutationFn: (locked: boolean) =>
      apiFetch<{ updated: number }>('/api/assessments/scores/lock', {
        method: 'POST',
        body: JSON.stringify({ classId, subjectId: activeSubjectId, termId: effectiveTermId, locked }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['score-grid', classId, activeSubjectId, effectiveTermId] });
    },
  });

  const addCa = useMutation({
    mutationFn: () =>
      apiFetch('/api/assessments/manual-ca', {
        method: 'POST',
        body: JSON.stringify({
          name: caName.trim(),
          maxScore: Number(caMax),
          classId,
          termId: effectiveTermId,
        }),
      }),
    onSuccess: () => {
      setCaName('');
      setCaMax('');
      queryClient.invalidateQueries({ queryKey: ['assessment-types'] });
      queryClient.invalidateQueries({ queryKey: ['score-grid'] });
    },
  });

  const removeCa = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/assessments/manual-ca/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setConfirmingCaId(null);
      queryClient.invalidateQueries({ queryKey: ['assessment-types'] });
      queryClient.invalidateQueries({ queryKey: ['score-grid'] });
    },
  });

  const rows = grid.data?.rows ?? [];
  const types = grid.data?.types ?? [];
  const completeStudents = rows.filter((row) =>
    types.every((type) => valueFor(row.studentId, type.id) !== ''),
  ).length;

  const moveFocus = (
    event: KeyboardEvent<HTMLInputElement>,
    rowIndex: number,
    typeIndex: number,
  ) => {
    if (!['ArrowDown', 'ArrowUp', 'Enter'].includes(event.key)) return;
    event.preventDefault();
    const nextRow = event.key === 'ArrowUp' ? rowIndex - 1 : rowIndex + 1;
    document
      .querySelector<HTMLInputElement>(`input[data-cell="${nextRow}-${typeIndex}"]`)
      ?.focus();
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Assessments</h1>
        <p className="text-muted-foreground">Enter and lock continuous assessment scores.</p>
      </div>

      <Card>
        <CardContent className="flex flex-wrap gap-3 pt-6">
          <select
            aria-label="Class"
            className="h-11 rounded-md border border-border bg-card px-3 text-sm"
            value={classId}
            onChange={(event) => {
              setClassId(event.target.value);
              setEdits({});
              if (scoped) setSubjectId('');
            }}
          >
            <option value="">Select class</option>
            {(classes.data ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.levelName} {row.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Subject"
            className="h-11 rounded-md border border-border bg-card px-3 text-sm"
            value={activeSubjectId}
            onChange={(event) => {
              setSubjectId(event.target.value);
              setEdits({});
            }}
          >
            <option value="">Select subject</option>
            {subjectOptions.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Term"
            className="h-11 rounded-md border border-border bg-card px-3 text-sm"
            value={effectiveTermId}
            onChange={(event) => {
              setTermId(event.target.value);
              setEdits({});
              if (scoped) setSubjectId('');
            }}
          >
            <option value="">Select term</option>
            {(terms.data ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.name.charAt(0).toUpperCase() + row.name.slice(1)}
                {row.isCurrent ? ' (current)' : ''}
              </option>
            ))}
          </select>
          {scoped && classId && effectiveTermId && subjectOptions.length === 0 ? (
            <p className="w-full text-sm text-muted-foreground">
              You have no approved subject assignment for this class and term.
            </p>
          ) : null}

          <div className="flex w-full flex-wrap items-end gap-2 border-t border-border pt-3">
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium" htmlFor="manual-ca-name">
                Manual CA name
              </label>
              <Input
                id="manual-ca-name"
                className="w-40"
                placeholder="e.g. Project"
                value={caName}
                onChange={(event) => setCaName(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium" htmlFor="manual-ca-max">
                Max
              </label>
              <Input
                id="manual-ca-max"
                type="number"
                min={1}
                max={40}
                className="w-24"
                value={caMax}
                onChange={(event) => setCaMax(event.target.value)}
              />
            </div>
            <Button
              variant="secondary"
              onClick={() => addCa.mutate()}
              disabled={!caName.trim() || !Number(caMax) || !classId || !effectiveTermId}
              loading={addCa.isPending}
            >
              Add CA
            </Button>
            {!classId || !effectiveTermId ? (
              <p className="text-sm text-muted-foreground">
                Select a class and term to add or see CA components for that arm.
              </p>
            ) : null}
            {addCa.error ? (
              <p role="alert" className="w-full text-sm text-destructive">
                {addCa.error instanceof ApiError
                  ? addCa.error.message
                  : 'Could not add the CA'}
              </p>
            ) : null}
          </div>

          <div className="flex w-full flex-col gap-3 border-t border-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium">CA components</span>
              <span className="text-xs text-muted-foreground">
                {classId && effectiveTermId
                  ? `${caTotal} of 40 points used · ${Math.max(0, 40 - caTotal)} left`
                  : 'No class and term selected'}
              </span>
            </div>
            <div
              className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
              aria-hidden="true"
            >
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-300"
                style={{ width: `${Math.min(100, (caTotal / 40) * 100)}%` }}
              />
            </div>

            {caTypes.length === 0 ? (
              classId && effectiveTermId ? (
                <p className="text-sm text-muted-foreground">
                  No CA components yet for this class and term. Add one above, or post a
                  graded assignment to CA.
                </p>
              ) : null
            ) : (
              <div className="flex flex-wrap gap-2">
                {caTypes.map((type) =>
                  confirmingCaId === type.id ? (
                    <div
                      key={type.id}
                      className="flex min-w-52 flex-col gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2"
                    >
                      <p className="text-sm">
                        Remove <strong>{type.name}</strong> and its scores?
                      </p>
                      <div className="flex gap-2">
                        <Button
                          variant="destructive"
                          className="h-8 px-3 text-xs"
                          onClick={() => removeCa.mutate(type.id)}
                          loading={removeCa.isPending}
                        >
                          Remove
                        </Button>
                        <Button
                          variant="ghost"
                          className="h-8 px-3 text-xs"
                          onClick={() => setConfirmingCaId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div
                      key={type.id}
                      className="flex min-w-52 items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2 shadow-sm transition-colors hover:border-primary/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{type.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {type.maxScore} pts · {type.assignmentId ? 'assignment' : 'manual'}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${type.name}`}
                        className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => setConfirmingCaId(type.id)}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </button>
                    </div>
                  ),
                )}
              </div>
            )}
          </div>
          {removeCa.error ? (
            <p role="alert" className="w-full text-sm text-destructive">
              {removeCa.error instanceof ApiError
                ? removeCa.error.message
                : 'Could not remove the CA'}
            </p>
          ) : null}
        </CardContent>
      </Card>

      {!ready ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Select a class, subject and term to open the score grid.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="flex flex-col gap-4 pt-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">
                {completeStudents} of {rows.length} students fully scored
                {isLocked ? ' (scores locked)' : ''}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => save.mutate()} disabled={isLocked} loading={save.isPending}>
                  <Save className="size-4" aria-hidden="true" />
                  {save.isPending ? 'Saving...' : 'Save scores'}
                </Button>
                {isLocked ? (
                  <Button
                    variant="secondary"
                    onClick={() => lock.mutate(false)}
                    disabled={!canUnlock} loading={lock.isPending}
                    title={canUnlock ? 'Unlock scores' : 'Only an admin or exam officer can unlock'}
                  >
                    <Unlock className="size-4" aria-hidden="true" />
                    Unlock
                  </Button>
                ) : (
                  <Button variant="secondary" onClick={() => lock.mutate(true)} loading={lock.isPending}>
                    <Lock className="size-4" aria-hidden="true" />
                    Lock
                  </Button>
                )}
              </div>
            </div>

            {save.error ? (
              <p role="alert" className="text-sm text-destructive">
                {save.error instanceof ApiError ? save.error.message : 'Could not save'}
              </p>
            ) : null}
            {lock.error ? (
              <p role="alert" className="text-sm text-destructive">
                {lock.error instanceof ApiError ? lock.error.message : 'Could not update lock'}
              </p>
            ) : null}

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground">
                    <th className="p-2 font-medium">Student</th>
                    {types.map((type) => (
                      <th key={type.id} className="p-2 font-medium">
                        {type.name}
                        <span className="block text-xs">/{type.maxScore}</span>
                      </th>
                    ))}
                    <th className="p-2 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={types.length + 2} className="p-6 text-center text-muted-foreground">
                        No students in this class
                      </td>
                    </tr>
                  ) : (
                    rows.map((row, rowIndex) => {
                      const total = types.reduce(
                        (sum, type) => sum + (Number(valueFor(row.studentId, type.id)) || 0),
                        0,
                      );
                      return (
                        <tr key={row.studentId} className="border-b border-border">
                          <td className="p-2">
                            <p className="font-medium">{row.name}</p>
                            <p className="font-mono text-xs text-muted-foreground">
                              {row.regNumber ?? 'No reg number'}
                            </p>
                          </td>
                          {types.map((type, typeIndex) => {
                            const value = valueFor(row.studentId, type.id);
                            const entry = row.scores[type.id];
                            const isCbt = entry?.source === 'cbt';
                            const invalid = value !== '' && Number(value) > type.maxScore;
                            return (
                              <td key={type.id} className="p-2">
                                <Input
                                  aria-label={`${type.name} for ${row.name}`}
                                  data-cell={`${rowIndex}-${typeIndex}`}
                                  type="number"
                                  min={0}
                                  max={type.maxScore}
                                  step="0.5"
                                  disabled={isLocked || (isCbt && !canOverride)}
                                  aria-invalid={invalid}
                                  title={
                                    isCbt
                                      ? canOverride
                                        ? 'From a CBT exam; editing will mark it manual'
                                        : 'Entered by a CBT exam'
                                      : undefined
                                  }
                                  className={cn('w-24', invalid && 'border-destructive')}
                                  value={value}
                                  onChange={(event) =>
                                    setEdits((current) => ({
                                      ...current,
                                      [`${row.studentId}:${type.id}`]: event.target.value,
                                    }))
                                  }
                                  onKeyDown={(event) => moveFocus(event, rowIndex, typeIndex)}
                                />
                                {isCbt ? (
                                  <span className="mt-1 block text-xs text-muted-foreground">CBT</span>
                                ) : null}
                              </td>
                            );
                          })}
                          <td className="p-2 text-right font-mono font-medium">{total}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

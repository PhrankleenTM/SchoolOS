import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  Flag,
  Send,
  WifiOff,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { ApiError, apiFetch } from '../../lib/api';
import { cn } from '../../lib/cn';

type Question = {
  id: string;
  type: 'mcq_single' | 'mcq_multi' | 'true_false' | 'short_answer';
  text: string;
  marks: number;
  options: { id: string; label: string; text: string }[];
};

type AttemptData = {
  attempt: { id: string; status: string; expiresAt: string; score: string | null; maxScore: string | null };
  exam: { title: string; durationMinutes: number };
  questions: Question[];
  answers: {
    questionId: string;
    selectedOptionIds: string[];
    answerText: string | null;
    isFlagged: boolean;
  }[];
  remainingSeconds: number;
};

type AnswerState = { selectedOptionIds: string[]; answerText: string; isFlagged: boolean };
type SubmitResult = {
  released?: boolean;
  score?: string;
  maxScore?: string;
  correct?: number;
  total?: number;
  expired?: boolean;
};

const emptyAnswer: AnswerState = { selectedOptionIds: [], answerText: '', isFlagged: false };

const cacheKey = (attemptId: string) => `exam-answers:${attemptId}`;

function readCache(attemptId: string): Record<string, AnswerState> {
  try {
    const raw = window.localStorage.getItem(cacheKey(attemptId));
    return raw ? (JSON.parse(raw) as Record<string, AnswerState>) : {};
  } catch {
    return {};
  }
}

function writeCache(attemptId: string, value: Record<string, AnswerState>) {
  try {
    window.localStorage.setItem(cacheKey(attemptId), JSON.stringify(value));
  } catch {
    // Storage can be full or blocked; the server save still runs.
  }
}

function clearCache(attemptId: string) {
  try {
    window.localStorage.removeItem(cacheKey(attemptId));
  } catch {
    // Ignore storage errors.
  }
}

function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

export function ExamRoom() {
  const { id } = useParams();
  const [index, setIndex] = useState(0);
  const [edits, setEdits] = useState<Record<string, AnswerState>>({});
  const [pending, setPending] = useState<Record<string, AnswerState>>(() =>
    id ? readCache(id) : {},
  );
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  const [now, setNow] = useState(() => Date.now());
  const [confirming, setConfirming] = useState(false);
  const submittedRef = useRef(false);

  const attempt = useQuery({
    queryKey: ['attempt', id],
    queryFn: () => apiFetch<AttemptData>(`/api/cbt/attempts/${id}`),
    enabled: Boolean(id),
    refetchOnWindowFocus: false,
  });

  const saved = useMemo(
    () =>
      Object.fromEntries(
        (attempt.data?.answers ?? []).map((answer) => [
          answer.questionId,
          {
            selectedOptionIds: answer.selectedOptionIds,
            answerText: answer.answerText ?? '',
            isFlagged: answer.isFlagged,
          },
        ]),
      ) as Record<string, AnswerState>,
    [attempt.data],
  );

  const answerFor = (questionId: string): AnswerState =>
    edits[questionId] ?? pending[questionId] ?? saved[questionId] ?? emptyAnswer;

  const save = useMutation({
    mutationFn: (payload: { questionId: string } & AnswerState) =>
      apiFetch(`/api/cbt/attempts/${id}/answers`, {
        method: 'POST',
        body: JSON.stringify({ answers: [payload] }),
      }),
  });

  const clearPending = useCallback(
    (questionId: string) => {
      setPending((current) => {
        if (!(questionId in current)) return current;
        const next = { ...current };
        delete next[questionId];
        if (id) writeCache(id, next);
        return next;
      });
    },
    [id],
  );

  const pendingRef = useRef(pending);
  const saveRef = useRef(save);
  useEffect(() => {
    pendingRef.current = pending;
  }, [pending]);
  useEffect(() => {
    saveRef.current = save;
  });

  const flushPending = useCallback(async () => {
    for (const [questionId, value] of Object.entries(pendingRef.current)) {
      try {
        await saveRef.current.mutateAsync({ questionId, ...value });
        clearPending(questionId);
      } catch {
        return;
      }
    }
  }, [clearPending]);

  useEffect(() => {
    const handleOnline = () => {
      setOnline(true);
      void flushPending();
    };
    const handleOffline = () => setOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [flushPending]);

  useEffect(() => {
    if (online && Object.keys(pendingRef.current).length > 0) {
      void flushPending();
    }
  }, [online, flushPending]);

  const submit = useMutation({
    mutationFn: async () => {
      await flushPending();
      return apiFetch<SubmitResult>(`/api/cbt/attempts/${id}/submit`, { method: 'POST' });
    },
    onSuccess: () => {
      if (id) clearCache(id);
    },
  });

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const remaining = attempt.data
    ? Math.max(0, Math.floor((new Date(attempt.data.attempt.expiresAt).getTime() - now) / 1000))
    : null;

  useEffect(() => {
    if (
      remaining === 0 &&
      attempt.data?.attempt.status === 'in_progress' &&
      !submittedRef.current
    ) {
      submittedRef.current = true;
      submit.mutate();
    }
  }, [remaining, attempt.data, submit]);

  if (attempt.isLoading) {
    return <p className="text-sm text-muted-foreground">Loading exam...</p>;
  }
  if (attempt.error || !attempt.data) {
    return (
      <p className="text-sm text-muted-foreground">
        This exam could not be opened. It may have been submitted already.
      </p>
    );
  }

  const data = attempt.data;
  const questions = data.questions;
  const current = questions[index];

  const update = (questionId: string, next: AnswerState, persist = true) => {
    setEdits((currentEdits) => ({ ...currentEdits, [questionId]: next }));
    setPending((current) => {
      const nextPending = { ...current, [questionId]: next };
      if (id) writeCache(id, nextPending);
      return nextPending;
    });
    if (persist && online) {
      save.mutate({ questionId, ...next }, { onSuccess: () => clearPending(questionId) });
    }
  };

  const answeredCount = questions.filter((question) => {
    const answer = answerFor(question.id);
    return answer.selectedOptionIds.length > 0 || answer.answerText.trim() !== '';
  }).length;

  if (submit.data) {
    return (
      <div className="flex flex-1 flex-col gap-4">
        <Card>
          <CardContent className="flex flex-col items-start gap-3 pt-6">
            <h1 className="font-heading text-xl font-semibold">Exam submitted</h1>
            {submit.data.released === false ? (
              <p className="text-sm text-muted-foreground">
                Your answers were submitted. Your teacher will release the score.
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                Score: <strong>{submit.data.score ?? '0'}</strong> of {submit.data.maxScore}{' '}
                · {submit.data.correct} of {submit.data.total} objective questions correct.
              </p>
            )}
            <Link
              to="/portal"
              className="inline-flex h-11 items-center rounded-md bg-primary px-4 text-sm font-medium text-on-primary"
            >
              Back to portal
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!current) {
    return <p className="text-sm text-muted-foreground">This exam has no questions.</p>;
  }

  const answer = answerFor(current.id);
  const objective = current.type !== 'short_answer';

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-heading text-lg font-semibold">{data.exam.title}</h1>
          <p className="text-xs text-muted-foreground">
            {answeredCount} of {questions.length} answered · autosaves as you go
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'rounded-md px-3 py-2 font-mono text-sm',
              remaining !== null && remaining < 300
                ? 'bg-destructive/10 text-destructive'
                : 'bg-muted text-foreground',
            )}
            aria-live="polite"
          >
            {remaining === null ? '--:--' : formatTime(remaining)}
          </span>
          <Button
            variant={confirming ? 'destructive' : 'secondary'}
            onClick={() => (confirming ? submit.mutate() : setConfirming(true))}
            disabled={submit.isPending}
          >
            <Send className="size-4" aria-hidden="true" />
            {confirming ? 'Confirm submit' : 'Submit'}
          </Button>
        </div>
      </div>

      {!online ? (
        <p
          role="status"
          aria-atomic="true"
          className="flex items-center gap-2 rounded-md bg-accent/15 px-3 py-2 text-sm"
        >
          <WifiOff className="size-4" aria-hidden="true" />
          You are offline. Answers are kept on this device and will sync when you
          reconnect.
        </p>
      ) : Object.keys(pending).length > 0 ? (
        <p
          role="status"
          aria-atomic="true"
          className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm"
        >
          <CloudUpload className="size-4" aria-hidden="true" />
          {Object.keys(pending).length} answer
          {Object.keys(pending).length === 1 ? '' : 's'} saved on this device, syncing...
        </p>
      ) : null}

      {remaining !== null && remaining < 300 ? (
        <p className="flex items-center gap-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertTriangle className="size-4" aria-hidden="true" />
          Less than 5 minutes left.
        </p>
      ) : null}

      <Card>
        <CardContent className="flex flex-col gap-4 pt-6">
          <p className="text-xs text-muted-foreground">
            Question {index + 1} of {questions.length} · {current.marks} mark
            {current.marks === 1 ? '' : 's'}
          </p>
          <p className="text-xl leading-relaxed">{current.text}</p>

          {objective ? (
            <div className="flex flex-col gap-2" role="group" aria-label="Answer options">
              {current.options.map((option) => {
                const checked = answer.selectedOptionIds.includes(option.id);
                return (
                  <label
                    key={option.id}
                    className={cn(
                      'flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-sm',
                      checked
                        ? 'border-primary bg-primary/5'
                        : 'border-border hover:bg-muted',
                    )}
                  >
                    <input
                      type={current.type === 'mcq_multi' ? 'checkbox' : 'radio'}
                      name={`question-${current.id}`}
                      checked={checked}
                      onChange={() => {
                        const selectedOptionIds =
                          current.type === 'mcq_multi'
                            ? checked
                              ? answer.selectedOptionIds.filter((value) => value !== option.id)
                              : [...answer.selectedOptionIds, option.id]
                            : [option.id];
                        update(current.id, { ...answer, selectedOptionIds });
                      }}
                    />
                    <span className="font-mono text-xs text-muted-foreground">{option.label}</span>
                    {option.text}
                  </label>
                );
              })}
            </div>
          ) : (
            <textarea
              aria-label="Your answer"
              className="min-h-32 w-full rounded-md border border-border bg-card p-3 text-sm"
              value={answer.answerText}
              onChange={(event) =>
                update(current.id, { ...answer, answerText: event.target.value }, false)
              }
              onBlur={() => update(current.id, answerFor(current.id))}
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              variant="ghost"
              onClick={() =>
                update(current.id, { ...answer, isFlagged: !answer.isFlagged })
              }
            >
              <Flag
                className={cn('size-4', answer.isFlagged ? 'text-accent' : '')}
                aria-hidden="true"
              />
              {answer.isFlagged ? 'Unflag' : 'Flag for review'}
            </Button>
            <span className="text-xs text-muted-foreground" aria-live="polite">
              {!online
                ? 'Offline, kept on this device'
                : save.isPending
                  ? 'Saving...'
                  : save.isError
                    ? 'Could not save'
                    : 'Saved'}
            </span>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                onClick={() => setIndex((value) => Math.max(0, value - 1))}
                disabled={index === 0}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
                Previous
              </Button>
              <Button
                variant="secondary"
                onClick={() => setIndex((value) => Math.min(questions.length - 1, value + 1))}
                disabled={index === questions.length - 1}
              >
                Next
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>

          {save.error ? (
            <p role="alert" className="text-sm text-destructive">
              {save.error instanceof ApiError ? save.error.message : 'Could not save the answer'}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-2 pt-6">
          <p className="text-xs font-medium text-muted-foreground">Question navigator</p>
          <div className="grid grid-cols-6 gap-2 sm:grid-cols-10">
            {questions.map((question, position) => {
              const state = answerFor(question.id);
              const answered =
                state.selectedOptionIds.length > 0 || state.answerText.trim() !== '';
              return (
                <button
                  key={question.id}
                  type="button"
                  onClick={() => setIndex(position)}
                  aria-label={`Question ${position + 1}${answered ? ', answered' : ''}${state.isFlagged ? ', flagged' : ''}`}
                  aria-current={position === index ? 'step' : undefined}
                  className={cn(
                    'grid size-11 place-items-center rounded-md border text-sm',
                    position === index ? 'ring-2 ring-ring' : '',
                    state.isFlagged
                      ? 'border-accent text-accent'
                      : answered
                        ? 'border-primary bg-primary text-on-primary'
                        : 'border-border text-muted-foreground',
                  )}
                >
                  {position + 1}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { PortalBack } from '../../components/portal-back';
import { apiFetch } from '../../lib/api';
import { usePortalContext } from '../../lib/portal';

type QuizRow = {
  id: string;
  title: string;
  description: string | null;
  subjectName: string;
  termName: string;
  questions: number;
  attempt: { score: number; maxScore: number; submittedAt: string } | null;
};
type Question = {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  orderIndex: number;
};
type Detail = {
  quiz: { id: string; title: string; description: string | null };
  questions: Question[];
  attempt: {
    score: number;
    maxScore: number;
    answers: Record<string, number>;
    submittedAt: string;
  } | null;
};

export function PortalQuizzesPage() {
  const { studentId, activeChild } = usePortalContext();
  const queryClient = useQueryClient();
  const [openId, setOpenId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, Record<string, number>>>({});

  const list = useQuery({
    queryKey: ['my-quizzes', studentId],
    queryFn: () =>
      apiFetch<{ quizzes: QuizRow[] }>(
        `/api/quizzes/me${studentId ? `?studentId=${studentId}` : ''}`,
      ),
    enabled: Boolean(studentId),
  });
  const detail = useQuery({
    queryKey: ['my-quiz', openId, studentId],
    queryFn: () =>
      apiFetch<Detail>(
        `/api/quizzes/me/${openId}${studentId ? `?studentId=${studentId}` : ''}`,
      ),
    enabled: Boolean(openId),
  });

  const submit = useMutation({
    mutationFn: () =>
      apiFetch(`/api/quizzes/me/${openId}/submit`, {
        method: 'POST',
        body: JSON.stringify({ answers: answers[openId!] ?? {} }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-quiz'] });
      queryClient.invalidateQueries({ queryKey: ['my-quizzes'] });
    },
  });

  if (list.isLoading) return <p className="text-sm text-muted-foreground">Loading...</p>;
  if (list.error || !list.data) {
    return (
      <div className="flex flex-col gap-4">
        <PortalBack />
        <h1 className="font-heading text-xl font-semibold">Quizzes</h1>
        <p className="text-sm text-muted-foreground">
          Quizzes are not available for this account.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <PortalBack />
      <h1 className="font-heading text-xl font-semibold">
        {activeChild?.isSelf ? 'My quizzes' : `${activeChild?.name ?? 'Student'} -- quizzes`}
      </h1>

      {list.data.quizzes.length === 0 ? (
        <p className="text-sm text-muted-foreground">No quizzes right now.</p>
      ) : (
        list.data.quizzes.map((quiz) => {
          const current = openId === quiz.id ? detail.data : null;
          const chosen = answers[quiz.id] ?? {};
          const allAnswered =
            current && current.questions.every((question) => chosen[question.id] !== undefined);

          return (
            <Card key={quiz.id}>
              <CardContent className="flex flex-col gap-3 pt-6 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{quiz.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {quiz.subjectName} · {quiz.termName} term · {quiz.questions} questions
                      {quiz.attempt
                        ? ` · scored ${quiz.attempt.score}/${quiz.attempt.maxScore}`
                        : ''}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    onClick={() => setOpenId(openId === quiz.id ? null : quiz.id)}
                  >
                    {openId === quiz.id ? 'Hide' : quiz.attempt ? 'Review' : 'Open'}
                  </Button>
                </div>

                {openId === quiz.id && current ? (
                  <div className="flex flex-col gap-3 border-t border-border pt-3">
                    {current.quiz.description ? (
                      <p className="text-muted-foreground">{current.quiz.description}</p>
                    ) : null}

                    {current.questions.map((question, index) => {
                      const attempted = current.attempt;
                      const mine = attempted?.answers?.[question.id];
                      return (
                        <fieldset key={question.id} className="rounded-md border border-border p-3">
                          <legend className="px-1 text-sm font-medium">
                            {index + 1}. {question.prompt}
                          </legend>
                          <div className="mt-2 flex flex-col gap-1">
                            {question.options.map((option, optionIndex) => {
                              const isCorrect = attempted && question.correctIndex === optionIndex;
                              const isMine = attempted && mine === optionIndex;
                              return (
                                <label
                                  key={optionIndex}
                                  className={
                                    isCorrect
                                      ? 'flex items-center gap-2 rounded bg-primary/10 px-2 py-1 text-primary'
                                      : isMine
                                        ? 'flex items-center gap-2 rounded bg-destructive/10 px-2 py-1 text-destructive'
                                        : 'flex items-center gap-2 px-2 py-1'
                                  }
                                >
                                  <input
                                    type="radio"
                                    name={`${quiz.id}-${question.id}`}
                                    disabled={Boolean(attempted)}
                                    checked={attempted ? mine === optionIndex : chosen[question.id] === optionIndex}
                                    onChange={() =>
                                      setAnswers({
                                        ...answers,
                                        [quiz.id]: { ...chosen, [question.id]: optionIndex },
                                      })
                                    }
                                  />
                                  {option}
                                  {isCorrect ? ' (correct)' : isMine ? ' (your answer)' : ''}
                                </label>
                              );
                            })}
                          </div>
                        </fieldset>
                      );
                    })}

                    {current.attempt ? (
                      <p className="font-medium">
                        Score: {current.attempt.score}/{current.attempt.maxScore}
                      </p>
                    ) : (
                      <div>
                        <Button
                          onClick={() => submit.mutate()}
                          loading={submit.isPending}
                          disabled={!allAnswered}
                        >
                          Submit quiz
                        </Button>
                        {!allAnswered ? (
                          <p className="mt-1 text-xs text-muted-foreground">
                            Answer every question to submit.
                          </p>
                        ) : null}
                      </div>
                    )}
                    {submit.error ? (
                      <p role="alert" className="text-sm text-destructive">
                        Could not submit the quiz
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </CardContent>
            </Card>
          );
        })
      )}
    </div>
  );
}

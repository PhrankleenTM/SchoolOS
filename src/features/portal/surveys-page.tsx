import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { PortalBack } from '../../components/portal-back';
import { apiFetch } from '../../lib/api';
import { usePortalContext } from '../../lib/portal';

type Question = {
  id: string;
  prompt: string;
  type: string;
  options: string[];
  orderIndex: number;
};

type SurveyRow = {
  id: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  answers: { questionId: string; value: string }[] | null;
  submittedAt: string | null;
  questions: Question[];
};

type Response = { child: { name: string }; surveys: SurveyRow[] };

const day = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString('en-NG', { dateStyle: 'medium' }) : '-';

export function PortalSurveysPage() {
  const { studentId, activeChild } = usePortalContext();
  const queryClient = useQueryClient();
  const [answers, setAnswers] = useState<Record<string, Record<string, string>>>({});

  const { data, isLoading, error } = useQuery({
    queryKey: ['my-surveys', studentId],
    queryFn: () =>
      apiFetch<Response>(`/api/surveys/me${studentId ? `?studentId=${studentId}` : ''}`),
    enabled: Boolean(studentId),
  });

  const submit = useMutation({
    mutationFn: ({ surveyId }: { surveyId: string }) =>
      apiFetch(`/api/surveys/${surveyId}/respond`, {
        method: 'POST',
        body: JSON.stringify({
          answers: Object.entries(answers[surveyId] ?? {}).map(([questionId, value]) => ({
            questionId,
            value,
          })),
        }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['my-surveys'] }),
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading...</p>;
  if (error || !data) {
    return (
      <div className="flex flex-col gap-4">
        <PortalBack />
        <h1 className="font-heading text-xl font-semibold">Surveys</h1>
        <p className="text-sm text-muted-foreground">
          Surveys are not available for this account.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <PortalBack />
      <h1 className="font-heading text-xl font-semibold">
        {activeChild?.isSelf ? 'My surveys' : `${activeChild?.name ?? 'Student'} -- surveys`}
      </h1>

      {data.surveys.length === 0 ? (
        <p className="text-sm text-muted-foreground">No surveys right now.</p>
      ) : (
        data.surveys.map((survey) => {
          const existing = new Map(
            (survey.answers ?? []).map((answer) => [answer.questionId, answer.value]),
          );
          const valueFor = (questionId: string) =>
            answers[survey.id]?.[questionId] ?? existing.get(questionId) ?? '';

          return (
            <Card key={survey.id}>
              <CardHeader className="pb-2">
                <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
                  {survey.title}
                  {survey.submittedAt ? (
                    <span className="rounded-full bg-primary/10 px-2 py-1 text-xs font-medium text-primary">
                      Submitted
                    </span>
                  ) : null}
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 text-sm">
                {survey.description ? (
                  <p className="text-muted-foreground">{survey.description}</p>
                ) : null}
                <p className="text-xs text-muted-foreground">Due {day(survey.dueDate)}</p>

                {survey.questions.map((question) => (
                  <div key={question.id} className="flex flex-col gap-1.5">
                    <label className="font-medium" htmlFor={`${survey.id}-${question.id}`}>
                      {question.prompt}
                    </label>
                    {question.type === 'choice' ? (
                      <select
                        id={`${survey.id}-${question.id}`}
                        className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                        value={valueFor(question.id)}
                        onChange={(event) =>
                          setAnswers({
                            ...answers,
                            [survey.id]: {
                              ...(answers[survey.id] ?? {}),
                              [question.id]: event.target.value,
                            },
                          })
                        }
                      >
                        <option value="">Select an option</option>
                        {question.options.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    ) : question.type === 'rating' ? (
                      <select
                        id={`${survey.id}-${question.id}`}
                        className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                        value={valueFor(question.id)}
                        onChange={(event) =>
                          setAnswers({
                            ...answers,
                            [survey.id]: {
                              ...(answers[survey.id] ?? {}),
                              [question.id]: event.target.value,
                            },
                          })
                        }
                      >
                        <option value="">Rate</option>
                        {[1, 2, 3, 4, 5].map((rating) => (
                          <option key={rating} value={String(rating)}>
                            {rating}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <Input
                        id={`${survey.id}-${question.id}`}
                        value={valueFor(question.id)}
                        onChange={(event) =>
                          setAnswers({
                            ...answers,
                            [survey.id]: {
                              ...(answers[survey.id] ?? {}),
                              [question.id]: event.target.value,
                            },
                          })
                        }
                      />
                    )}
                  </div>
                ))}

                <div>
                  <Button
                    onClick={() => submit.mutate({ surveyId: survey.id })}
                    loading={submit.isPending}
                  >
                    {survey.submittedAt ? 'Update response' : 'Submit'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })
      )}
      {submit.error ? (
        <p role="alert" className="text-sm text-destructive">
          Could not save your response
        </p>
      ) : null}
    </div>
  );
}

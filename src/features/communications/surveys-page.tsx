import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { ApiError, apiFetch } from '../../lib/api';

type SurveyRow = {
  id: string;
  title: string;
  description: string | null;
  audience: string;
  dueDate: string | null;
  active: boolean;
  questions: number;
  responses: number;
  createdAt: string;
};

type ResponseRow = {
  id: string;
  respondentName: string | null;
  answers: { questionId: string; value: string }[];
  submittedAt: string;
};

type QuestionDraft = { prompt: string; type: 'text' | 'rating' | 'choice'; options: string };

const day = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString('en-NG', { dateStyle: 'medium' }) : '-';

export function SurveysPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    title: '',
    description: '',
    audience: 'parents',
    dueDate: '',
  });
  const [questions, setQuestions] = useState<QuestionDraft[]>([
    { prompt: '', type: 'text', options: '' },
  ]);
  const [openId, setOpenId] = useState<string | null>(null);

  const surveys = useQuery({
    queryKey: ['surveys'],
    queryFn: () => apiFetch<SurveyRow[]>('/api/surveys'),
  });
  const responses = useQuery({
    queryKey: ['survey-responses', openId],
    queryFn: () => apiFetch<ResponseRow[]>(`/api/surveys/${openId}/responses`),
    enabled: Boolean(openId),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['surveys'] });

  const create = useMutation({
    mutationFn: () =>
      apiFetch('/api/surveys', {
        method: 'POST',
        body: JSON.stringify({
          title: form.title,
          ...(form.description ? { description: form.description } : {}),
          audience: form.audience,
          ...(form.dueDate ? { dueDate: form.dueDate } : {}),
          questions: questions.map((question) => ({
            prompt: question.prompt,
            type: question.type,
            ...(question.type === 'choice'
              ? {
                  options: question.options
                    .split(',')
                    .map((option) => option.trim())
                    .filter(Boolean),
                }
              : {}),
          })),
        }),
      }),
    onSuccess: () => {
      setForm({ title: '', description: '', audience: 'parents', dueDate: '' });
      setQuestions([{ prompt: '', type: 'text', options: '' }]);
      refresh();
    },
  });

  const toggle = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      apiFetch(`/api/surveys/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active }),
      }),
    onSuccess: refresh,
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/surveys/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setOpenId(null);
      refresh();
    },
  });

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Surveys</h1>
        <p className="text-muted-foreground">
          Ask parents or students a few questions and collect the answers.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>New survey</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              aria-label="Survey title"
              placeholder="Title"
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
            />
            <select
              aria-label="Survey audience"
              className="h-11 rounded-md border border-border bg-card px-3 text-sm"
              value={form.audience}
              onChange={(event) => setForm({ ...form, audience: event.target.value })}
            >
              <option value="parents">Parents</option>
              <option value="students">Students</option>
              <option value="staff">Staff</option>
              <option value="all">Everyone</option>
            </select>
            <Input
              aria-label="Survey due date"
              type="date"
              value={form.dueDate}
              onChange={(event) => setForm({ ...form, dueDate: event.target.value })}
            />
            <Input
              aria-label="Survey description"
              placeholder="Description (optional)"
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
            />
          </div>

          <div className="flex flex-col gap-3">
            {questions.map((question, index) => (
              <div
                key={index}
                className="grid gap-2 rounded-md border border-border p-3 sm:grid-cols-[1fr_auto_auto]"
              >
                <Input
                  aria-label={`Question ${index + 1}`}
                  placeholder={`Question ${index + 1}`}
                  value={question.prompt}
                  onChange={(event) =>
                    setQuestions(
                      questions.map((row, i) =>
                        i === index ? { ...row, prompt: event.target.value } : row,
                      ),
                    )
                  }
                />
                <select
                  aria-label={`Question ${index + 1} type`}
                  className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                  value={question.type}
                  onChange={(event) =>
                    setQuestions(
                      questions.map((row, i) =>
                        i === index
                          ? { ...row, type: event.target.value as QuestionDraft['type'] }
                          : row,
                      ),
                    )
                  }
                >
                  <option value="text">Text</option>
                  <option value="rating">Rating 1-5</option>
                  <option value="choice">Choice</option>
                </select>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove question ${index + 1}`}
                  disabled={questions.length === 1}
                  onClick={() => setQuestions(questions.filter((_, i) => i !== index))}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
                {question.type === 'choice' ? (
                  <Input
                    aria-label={`Question ${index + 1} options`}
                    placeholder="Options, comma separated"
                    className="sm:col-span-3"
                    value={question.options}
                    onChange={(event) =>
                      setQuestions(
                        questions.map((row, i) =>
                          i === index ? { ...row, options: event.target.value } : row,
                        ),
                      )
                    }
                  />
                ) : null}
              </div>
            ))}
            <div>
              <Button
                variant="secondary"
                onClick={() =>
                  setQuestions([...questions, { prompt: '', type: 'text', options: '' }])
                }
              >
                <Plus className="size-4" aria-hidden="true" />
                Add question
              </Button>
            </div>
          </div>

          <div>
            <Button
              onClick={() => create.mutate()}
              loading={create.isPending}
              disabled={
                !form.title.trim() || questions.some((question) => !question.prompt.trim())
              }
            >
              Create survey
            </Button>
            {create.error ? (
              <p role="alert" className="mt-2 text-sm text-destructive">
                {create.error instanceof ApiError ? create.error.message : 'Could not create'}
              </p>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Surveys</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {(surveys.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">No surveys yet.</p>
          ) : (
            (surveys.data ?? []).map((row) => (
              <div key={row.id} className="rounded-md border border-border p-3 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{row.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {row.active ? 'Open' : 'Closed'} · {row.audience} · due {day(row.dueDate)} ·{' '}
                      {row.questions} question{row.questions === 1 ? '' : 's'} · {row.responses}{' '}
                      response{row.responses === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Button
                      variant="ghost"
                      onClick={() => setOpenId(openId === row.id ? null : row.id)}
                    >
                      Responses
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => toggle.mutate({ id: row.id, active: !row.active })}
                    >
                      {row.active ? 'Close' : 'Reopen'}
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

                {openId === row.id ? (
                  <div className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">
                    {responses.isLoading ? (
                      <p>Loading responses...</p>
                    ) : (responses.data ?? []).length === 0 ? (
                      <p>No responses yet.</p>
                    ) : (
                      <ul className="flex flex-col gap-2">
                        {(responses.data ?? []).map((response) => (
                          <li key={response.id} className="rounded border border-border p-2">
                            <p className="font-medium text-foreground">
                              {response.respondentName ?? 'Anonymous'} ·{' '}
                              {day(response.submittedAt)}
                            </p>
                            <ul>
                              {response.answers.map((answer, index) => (
                                <li key={index}>
                                  {answer.questionId.slice(0, 8)}: {answer.value}
                                </li>
                              ))}
                            </ul>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : null}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

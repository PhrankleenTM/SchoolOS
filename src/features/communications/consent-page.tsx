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

type FormRow = {
  id: string;
  title: string;
  body: string | null;
  dueDate: string | null;
  active: boolean;
  accepted: number;
  declined: number;
  createdAt: string;
};

type ResponseRow = {
  id: string;
  studentName: string;
  regNumber: string | null;
  response: string;
  note: string | null;
  respondedAt: string;
};

const day = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString('en-NG', { dateStyle: 'medium' }) : '-';

export function ConsentPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ title: '', body: '', dueDate: '' });
  const [openId, setOpenId] = useState<string | null>(null);

  const forms = useQuery({
    queryKey: ['consent-forms'],
    queryFn: () => apiFetch<FormRow[]>('/api/consent'),
  });
  const responses = useQuery({
    queryKey: ['consent-responses', openId],
    queryFn: () => apiFetch<ResponseRow[]>(`/api/consent/${openId}/responses`),
    enabled: Boolean(openId),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['consent-forms'] });

  const create = useMutation({
    mutationFn: () =>
      apiFetch('/api/consent', {
        method: 'POST',
        body: JSON.stringify({
          title: form.title,
          ...(form.body ? { body: form.body } : {}),
          ...(form.dueDate ? { dueDate: form.dueDate } : {}),
        }),
      }),
    onSuccess: () => {
      setForm({ title: '', body: '', dueDate: '' });
      refresh();
    },
  });

  const toggle = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      apiFetch(`/api/consent/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active }),
      }),
    onSuccess: refresh,
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/consent/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setOpenId(null);
      refresh();
    },
  });

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Consent forms</h1>
        <p className="text-muted-foreground">
          Ask families to accept or decline, and track who has responded.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>New form</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              create.mutate();
            }}
          >
            <Input
              aria-label="Form title"
              placeholder="Title, e.g. Trip permission"
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              required
            />
            <Input
              aria-label="Due date"
              type="date"
              value={form.dueDate}
              onChange={(event) => setForm({ ...form, dueDate: event.target.value })}
            />
            <textarea
              aria-label="Form details"
              placeholder="What are you asking for? (optional)"
              className="min-h-20 rounded-md border border-border bg-card p-3 text-sm sm:col-span-2"
              value={form.body}
              onChange={(event) => setForm({ ...form, body: event.target.value })}
            />
            <div className="sm:col-span-2">
              <Button type="submit" loading={create.isPending} disabled={!form.title.trim()}>
                <Plus className="size-4" aria-hidden="true" />
                Create form
              </Button>
              {create.error ? (
                <p role="alert" className="mt-2 text-sm text-destructive">
                  {create.error instanceof ApiError ? create.error.message : 'Could not create'}
                </p>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Forms</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {(forms.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">No consent forms yet.</p>
          ) : (
            (forms.data ?? []).map((row) => (
              <div key={row.id} className="rounded-md border border-border p-3 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{row.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {row.active ? 'Open' : 'Closed'} · due {day(row.dueDate)} ·{' '}
                      {row.accepted} accepted · {row.declined} declined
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
                  <div className="mt-3 border-t border-border pt-3">
                    {responses.isLoading ? (
                      <p className="text-xs text-muted-foreground">Loading responses...</p>
                    ) : (responses.data ?? []).length === 0 ? (
                      <p className="text-xs text-muted-foreground">No responses yet.</p>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Student</TableHead>
                            <TableHead>Response</TableHead>
                            <TableHead>Note</TableHead>
                            <TableHead>When</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {(responses.data ?? []).map((response) => (
                            <TableRow key={response.id}>
                              <TableCell>
                                <p className="font-medium">{response.studentName}</p>
                                <p className="font-mono text-xs text-muted-foreground">
                                  {response.regNumber ?? '-'}
                                </p>
                              </TableCell>
                              <TableCell className="capitalize">{response.response}</TableCell>
                              <TableCell className="text-muted-foreground">
                                {response.note ?? '-'}
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground">
                                {day(response.respondedAt)}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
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

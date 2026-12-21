import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { PortalBack } from '../../components/portal-back';
import { apiFetch } from '../../lib/api';
import { usePortalContext } from '../../lib/portal';

type FormRow = {
  id: string;
  title: string;
  body: string | null;
  dueDate: string | null;
  response: string | null;
  note: string | null;
  respondedAt: string | null;
};

type Response = { child: { name: string }; forms: FormRow[] };

const day = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString('en-NG', { dateStyle: 'medium' }) : '-';

export function PortalConsentPage() {
  const { studentId, activeChild } = usePortalContext();
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState<Record<string, string>>({});

  const { data, isLoading, error } = useQuery({
    queryKey: ['my-consent', studentId],
    queryFn: () =>
      apiFetch<Response>(`/api/consent/me${studentId ? `?studentId=${studentId}` : ''}`),
    enabled: Boolean(studentId),
  });

  const respond = useMutation({
    mutationFn: ({
      formId,
      response,
    }: {
      formId: string;
      response: 'accepted' | 'declined';
    }) =>
      apiFetch(`/api/consent/${formId}/respond`, {
        method: 'POST',
        body: JSON.stringify({
          response,
          ...(notes[formId] ? { note: notes[formId] } : {}),
        }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['my-consent'] }),
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading...</p>;
  if (error || !data) {
    return (
      <div className="flex flex-col gap-4">
        <PortalBack />
        <h1 className="font-heading text-xl font-semibold">Forms</h1>
        <p className="text-sm text-muted-foreground">
          Consent forms are not available for this account.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <PortalBack />
      <h1 className="font-heading text-xl font-semibold">
        {activeChild?.isSelf ? 'My forms' : `${activeChild?.name ?? 'Student'} -- forms`}
      </h1>

      {data.forms.length === 0 ? (
        <p className="text-sm text-muted-foreground">No consent forms right now.</p>
      ) : (
        data.forms.map((form) => (
          <Card key={form.id}>
            <CardHeader className="pb-2">
              <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
                {form.title}
                <span
                  className={
                    form.response === 'accepted'
                      ? 'rounded-full bg-primary/10 px-2 py-1 text-xs font-medium text-primary'
                      : form.response === 'declined'
                        ? 'rounded-full bg-destructive/10 px-2 py-1 text-xs font-medium text-destructive'
                        : 'rounded-full bg-muted px-2 py-1 text-xs font-medium text-muted-foreground'
                  }
                >
                  {form.response ?? 'awaiting your response'}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              {form.body ? <p className="text-muted-foreground">{form.body}</p> : null}
              <p className="text-xs text-muted-foreground">
                Due {day(form.dueDate)}
                {form.respondedAt ? ` · you responded ${day(form.respondedAt)}` : ''}
              </p>

              <Input
                aria-label={`Note for ${form.title}`}
                placeholder="Optional note"
                value={notes[form.id] ?? form.note ?? ''}
                onChange={(event) =>
                  setNotes({ ...notes, [form.id]: event.target.value })
                }
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  onClick={() => respond.mutate({ formId: form.id, response: 'accepted' })}
                  loading={respond.isPending}
                >
                  Accept
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => respond.mutate({ formId: form.id, response: 'declined' })}
                  loading={respond.isPending}
                >
                  Decline
                </Button>
              </div>
            </CardContent>
          </Card>
        ))
      )}
      {respond.error ? (
        <p role="alert" className="text-sm text-destructive">
          Could not save your response
        </p>
      ) : null}
    </div>
  );
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { PortalBack } from '../../components/portal-back';
import { apiFetch } from '../../lib/api';
import { usePortalContext } from '../../lib/portal';

type Row = {
  id: string;
  subjectName: string;
  termName: string;
  title: string;
  body: string | null;
  creatorName: string | null;
  createdAt: string;
  replies: number;
};
type Reply = { id: string; body: string; authorName: string | null; createdAt: string };

export function PortalDiscussionsPage() {
  const { studentId, activeChild } = usePortalContext();
  const queryClient = useQueryClient();
  const [openId, setOpenId] = useState<string | null>(null);
  const [reply, setReply] = useState('');

  const { data, isLoading, error } = useQuery({
    queryKey: ['my-discussions', studentId],
    queryFn: () =>
      apiFetch<{ discussions: Row[] }>(
        `/api/discussions/me${studentId ? `?studentId=${studentId}` : ''}`,
      ),
    enabled: Boolean(studentId),
  });
  const detail = useQuery({
    queryKey: ['my-discussion', openId, studentId],
    queryFn: () =>
      apiFetch<{ discussion: Row; replies: Reply[] }>(
        `/api/discussions/me/${openId}${studentId ? `?studentId=${studentId}` : ''}`,
      ),
    enabled: Boolean(openId),
  });

  const addReply = useMutation({
    mutationFn: () =>
      apiFetch(`/api/discussions/me/${openId}/replies`, {
        method: 'POST',
        body: JSON.stringify({ body: reply }),
      }),
    onSuccess: () => {
      setReply('');
      queryClient.invalidateQueries({ queryKey: ['my-discussion'] });
      queryClient.invalidateQueries({ queryKey: ['my-discussions'] });
    },
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading...</p>;
  if (error || !data) {
    return (
      <div className="flex flex-col gap-4">
        <PortalBack />
        <h1 className="font-heading text-xl font-semibold">Discussions</h1>
        <p className="text-sm text-muted-foreground">
          Discussions are not available for this account.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <PortalBack />
      <h1 className="font-heading text-xl font-semibold">
        {activeChild?.isSelf
          ? 'Class discussions'
          : `${activeChild?.name ?? 'Student'} -- discussions`}
      </h1>

      {data.discussions.length === 0 ? (
        <p className="text-sm text-muted-foreground">No discussions yet.</p>
      ) : (
        data.discussions.map((row) => (
          <Card key={row.id}>
            <CardContent className="flex flex-col gap-2 pt-6 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{row.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {row.subjectName} · {row.termName} term · {row.creatorName ?? 'Staff'} ·{' '}
                    {row.replies} replies
                  </p>
                </div>
                <Button
                  variant="ghost"
                  onClick={() => setOpenId(openId === row.id ? null : row.id)}
                >
                  {openId === row.id ? 'Hide' : 'Open'}
                </Button>
              </div>

              {openId === row.id ? (
                <div className="flex flex-col gap-2 border-t border-border pt-2">
                  {row.body ? <p className="text-muted-foreground">{row.body}</p> : null}
                  {(detail.data?.replies ?? []).map((entry) => (
                    <div key={entry.id} className="rounded bg-muted px-3 py-2 text-xs">
                      <p className="text-muted-foreground">
                        <span className="font-medium text-foreground">
                          {entry.authorName ?? 'Member'}
                        </span>{' '}
                        · {new Date(entry.createdAt).toLocaleDateString()}
                      </p>
                      <p className="mt-1">{entry.body}</p>
                    </div>
                  ))}
                  <form
                    className="flex gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      addReply.mutate();
                    }}
                  >
                    <Input
                      aria-label="Reply"
                      placeholder="Write a reply"
                      value={reply}
                      onChange={(event) => setReply(event.target.value)}
                    />
                    <Button type="submit" disabled={!reply.trim()} loading={addReply.isPending}>
                      Reply
                    </Button>
                  </form>
                </div>
              ) : null}
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}

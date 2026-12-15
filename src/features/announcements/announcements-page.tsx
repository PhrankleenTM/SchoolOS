import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { ApiError, apiFetch } from '../../lib/api';
import { useSession } from '../../lib/session';

type Announcement = {
  id: string;
  title: string;
  body: string;
  audience: string;
  classId: string | null;
  createdAt: string;
  authorName: string | null;
};

type ClassRow = { id: string; name: string; levelName: string };

const audiences = ['all', 'class', 'staff', 'parents', 'students'] as const;

export function AnnouncementsPage() {
  const { data: session } = useSession();
  const canManage = session?.user.role === 'school_admin' || session?.user.role === 'teacher';
  const queryClient = useQueryClient();

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<(typeof audiences)[number]>('all');
  const [classId, setClassId] = useState('');

  const announcements = useQuery({
    queryKey: ['announcements'],
    queryFn: () => apiFetch<Announcement[]>('/api/announcements'),
  });
  const classes = useQuery({
    queryKey: ['classes'],
    queryFn: () => apiFetch<ClassRow[]>('/api/academics/classes'),
  });

  const create = useMutation({
    mutationFn: () =>
      apiFetch('/api/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title,
          body,
          audience,
          ...(audience === 'class' && classId ? { classId } : {}),
        }),
      }),
    onSuccess: () => {
      setTitle('');
      setBody('');
      queryClient.invalidateQueries({ queryKey: ['announcements'] });
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/announcements/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['announcements'] }),
  });

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Announcements</h1>
        <p className="text-muted-foreground">Send a notice to the whole school or a group.</p>
      </div>

      {canManage ? (
        <Card>
          <CardHeader>
            <CardTitle>New announcement</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="flex flex-col gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                create.mutate();
              }}
            >
              <Input
                aria-label="Title"
                placeholder="Title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                required
              />
              <textarea
                aria-label="Message"
                className="min-h-24 w-full rounded-md border border-border bg-card p-3 text-sm"
                placeholder="Message"
                value={body}
                onChange={(event) => setBody(event.target.value)}
                required
              />
              <div className="flex flex-wrap gap-2">
                <select
                  aria-label="Audience"
                  className="h-11 rounded-md border border-border bg-card px-3 text-sm capitalize"
                  value={audience}
                  onChange={(event) =>
                    setAudience(event.target.value as (typeof audiences)[number])
                  }
                >
                  {audiences.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
                {audience === 'class' ? (
                  <select
                    aria-label="Class"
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
                ) : null}
                <Button type="submit" disabled={create.isPending}>
                  <Plus className="size-4" aria-hidden="true" />
                  {create.isPending ? 'Sending...' : 'Publish'}
                </Button>
              </div>
              {create.error ? (
                <p role="alert" className="text-sm text-destructive">
                  {create.error instanceof ApiError ? create.error.message : 'Could not send'}
                </p>
              ) : null}
            </form>
          </CardContent>
        </Card>
      ) : null}

      <ul className="flex flex-col gap-3">
        {(announcements.data ?? []).length === 0 ? (
          <li className="text-sm text-muted-foreground">No announcements yet.</li>
        ) : (
          announcements.data?.map((row) => (
            <li key={row.id}>
              <Card>
                <CardContent className="flex items-start justify-between gap-3 pt-6">
                  <div>
                    <p className="font-medium">{row.title}</p>
                    <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">
                      {row.body}
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {row.audience} · {row.authorName ?? 'System'} ·{' '}
                      {new Date(row.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  {session?.user.role === 'school_admin' ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete ${row.title}`}
                      onClick={() => remove.mutate(row.id)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  ) : null}
                </CardContent>
              </Card>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Send, Trash2 } from 'lucide-react';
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
import { ROLE_LABELS, STAFF_ROLE_OPTIONS } from '../../lib/roles';
import { useConfig } from '../../lib/session';

type Template = {
  id: string;
  name: string;
  channel: string;
  subject: string | null;
  body: string;
};

type LogRow = {
  id: string;
  channel: string;
  recipient: string;
  recipientName: string | null;
  subject: string | null;
  status: string;
  provider: string | null;
  error: string | null;
  sentAt: string | null;
  createdAt: string;
  sentByName: string | null;
};

type SendResult = {
  sent: number;
  queued: number;
  failed: number;
  skipped: number;
  recipients: number;
};

type ClassRow = { id: string; name: string; levelName: string };

const CHANNELS = [
  { value: 'in_app', label: 'In-app notification' },
  { value: 'sms', label: 'SMS' },
  { value: 'email', label: 'Email' },
] as const;

const ROLE_OPTIONS = [...STAFF_ROLE_OPTIONS, 'student', 'parent'] as const;

export function CommunicationsPage() {
  const queryClient = useQueryClient();
  const { data: config } = useConfig();
  const [channel, setChannel] = useState<'in_app' | 'sms' | 'email'>('in_app');
  const [audience, setAudience] = useState<'class' | 'role' | 'all'>('class');
  const [classId, setClassId] = useState('');
  const [role, setRole] = useState<string>('parent');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [templateName, setTemplateName] = useState('');

  const templates = useQuery({
    queryKey: ['message-templates'],
    queryFn: () => apiFetch<Template[]>('/api/communications/templates'),
  });
  const logs = useQuery({
    queryKey: ['message-log'],
    queryFn: () => apiFetch<LogRow[]>('/api/communications/log'),
  });
  const classes = useQuery({
    queryKey: ['classes'],
    queryFn: () => apiFetch<ClassRow[]>('/api/academics/classes'),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['message-templates'] });
    queryClient.invalidateQueries({ queryKey: ['message-log'] });
  };

  const send = useMutation({
    mutationFn: () =>
      apiFetch<SendResult>('/api/communications/send', {
        method: 'POST',
        body: JSON.stringify({
          channel,
          audience,
          ...(audience === 'class' ? { classId } : {}),
          ...(audience === 'role' ? { role } : {}),
          ...(channel !== 'sms' && subject ? { subject } : {}),
          body,
        }),
      }),
    onSuccess: refresh,
  });

  const createTemplate = useMutation({
    mutationFn: () =>
      apiFetch('/api/communications/templates', {
        method: 'POST',
        body: JSON.stringify({
          name: templateName,
          channel,
          ...(subject ? { subject } : {}),
          body,
        }),
      }),
    onSuccess: () => {
      setTemplateName('');
      refresh();
    },
  });

  const removeTemplate = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/communications/templates/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  const canSend =
    body.trim() !== '' &&
    (audience !== 'class' || Boolean(classId)) &&
    (audience !== 'role' || Boolean(role));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Communications</h1>
        <p className="text-muted-foreground">
          Send in-app, SMS or email messages to a class, a role or everyone.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Compose</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Channel"
                className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                value={channel}
                onChange={(event) =>
                  setChannel(event.target.value as 'in_app' | 'sms' | 'email')
                }
              >
                {CHANNELS.filter(
                  (item) =>
                    item.value !== 'sms' ||
                    config?.features?.sms_notifications !== false,
                ).map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Audience"
                className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                value={audience}
                onChange={(event) =>
                  setAudience(event.target.value as 'class' | 'role' | 'all')
                }
              >
                <option value="class">A class</option>
                <option value="role">A role</option>
                <option value="all">Everyone</option>
              </select>
              {audience === 'class' ? (
                <select
                  aria-label="Class"
                  className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                  value={classId}
                  onChange={(event) => setClassId(event.target.value)}
                >
                  <option value="">Select class</option>
                  {(classes.data ?? []).map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.levelName} {row.name}
                    </option>
                  ))}
                </select>
              ) : audience === 'role' ? (
                <select
                  aria-label="Role"
                  className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                  value={role}
                  onChange={(event) => setRole(event.target.value)}
                >
                  {ROLE_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {ROLE_LABELS[value] ?? value}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>

            <select
              aria-label="Load a template"
              className="h-11 rounded-md border border-border bg-card px-3 text-sm"
              value=""
              onChange={(event) => {
                const template = (templates.data ?? []).find(
                  (row) => row.id === event.target.value,
                );
                if (template) {
                  setChannel(template.channel as 'in_app' | 'sms' | 'email');
                  setSubject(template.subject ?? '');
                  setBody(template.body);
                }
              }}
            >
              <option value="">Load a template (optional)</option>
              {(templates.data ?? []).map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>

            {channel !== 'sms' ? (
              <Input
                aria-label="Message subject"
                placeholder="Subject"
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
              />
            ) : null}

            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium" htmlFor="message-body">
                Message
              </label>
              <textarea
                id="message-body"
                className="min-h-28 w-full rounded-md border border-border bg-card p-3 text-sm"
                value={body}
                onChange={(event) => setBody(event.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={() => send.mutate()} disabled={!canSend} loading={send.isPending}>
                <Send className="size-4" aria-hidden="true" />
                {send.isPending ? 'Sending...' : 'Send'}
              </Button>
              {send.data ? (
                <p role="status" className="text-sm text-muted-foreground">
                  {send.data.sent} sent, {send.data.queued} queued, {send.data.failed} failed,{' '}
                  {send.data.skipped} skipped of {send.data.recipients} recipients.
                </p>
              ) : null}
            </div>
            {send.error ? (
              <p role="alert" className="text-sm text-destructive">
                {send.error instanceof ApiError ? send.error.message : 'Could not send'}
              </p>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Templates</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              <Input
                aria-label="Template name"
                placeholder="Template name"
                className="min-w-40 flex-1"
                value={templateName}
                onChange={(event) => setTemplateName(event.target.value)}
              />
              <Button
                variant="secondary"
                onClick={() => createTemplate.mutate()}
                disabled={!templateName || !body.trim()} loading={createTemplate.isPending}
              >
                Save current message
              </Button>
            </div>
            <ul className="flex flex-col divide-y divide-border text-sm">
              {(templates.data ?? []).length === 0 ? (
                <li className="py-2 text-muted-foreground">No templates yet.</li>
              ) : (
                templates.data?.map((row) => (
                  <li key={row.id} className="flex items-start justify-between gap-2 py-2">
                    <div>
                      <p className="font-medium">{row.name}</p>
                      <p className="line-clamp-2 text-xs text-muted-foreground">
                        {row.channel} · {row.body}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete template ${row.name}`}
                      onClick={() => removeTemplate.mutate(row.id)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </li>
                ))
              )}
            </ul>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Message log</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Channel</TableHead>
                <TableHead>Recipient</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Sent by</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(logs.data ?? []).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    Nothing sent yet
                  </TableCell>
                </TableRow>
              ) : (
                logs.data?.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{new Date(row.createdAt).toLocaleString()}</TableCell>
                    <TableCell className="capitalize">{row.channel.replace('_', '-')}</TableCell>
                    <TableCell>
                      <p className="font-medium">{row.recipientName ?? '-'}</p>
                      <p className="text-xs text-muted-foreground">{row.recipient}</p>
                    </TableCell>
                    <TableCell>
                      <span className="capitalize">{row.status}</span>
                      {row.error ? (
                        <span className="block text-xs text-muted-foreground">{row.error}</span>
                      ) : null}
                    </TableCell>
                    <TableCell>{row.sentByName ?? '-'}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

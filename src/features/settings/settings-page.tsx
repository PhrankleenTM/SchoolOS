import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { ApiError, apiFetch } from '../../lib/api';

type SchoolSettings = {
  attendanceEditWindowDays?: number;
  withholdResultsForUnpaidFees?: boolean;
  lateFeeGraceDays?: number;
  libraryFinePerDayKobo?: number;
};

type School = {
  id: string;
  name: string;
  motto: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  logoUrl: string | null;
  settings: SchoolSettings;
};

const profileFields = [
  { key: 'name', label: 'School name', type: 'text' },
  { key: 'motto', label: 'Motto', type: 'text' },
  { key: 'address', label: 'Address', type: 'text' },
  { key: 'phone', label: 'Phone', type: 'text' },
  { key: 'email', label: 'Email', type: 'email' },
  { key: 'logoUrl', label: 'Logo URL', type: 'url' },
] as const;

export function SettingsPage() {
  const queryClient = useQueryClient();
  const [text, setText] = useState<Record<string, string>>({});
  const [policies, setPolicies] = useState<SchoolSettings>({});

  const { data, isLoading } = useQuery({
    queryKey: ['settings'],
    queryFn: () => apiFetch<School>('/api/settings'),
  });

  const save = useMutation({
    mutationFn: () =>
      apiFetch('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          name: textValue('name'),
          motto: textValue('motto'),
          address: textValue('address'),
          phone: textValue('phone'),
          email: textValue('email'),
          ...(textValue('logoUrl') ? { logoUrl: textValue('logoUrl') } : {}),
          settings: {
            attendanceEditWindowDays: Number(policyValue('attendanceEditWindowDays') ?? 0),
            withholdResultsForUnpaidFees: Boolean(
              policyValue('withholdResultsForUnpaidFees'),
            ),
            lateFeeGraceDays: Number(policyValue('lateFeeGraceDays') ?? 0),
          },
        }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['settings'] }),
  });

  function textValue(key: (typeof profileFields)[number]['key']): string {
    return text[key] ?? data?.[key] ?? '';
  }

  function policyValue<K extends keyof SchoolSettings>(key: K): SchoolSettings[K] {
    return policies[key] ?? data?.settings?.[key];
  }

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Loading settings...</p>;
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Settings</h1>
        <p className="text-muted-foreground">School profile, branding and policies.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>School profile</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              save.mutate();
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              {profileFields.map((field) => (
                <div key={field.key} className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium" htmlFor={`setting-${field.key}`}>
                    {field.label}
                  </label>
                  <Input
                    id={`setting-${field.key}`}
                    type={field.type}
                    value={textValue(field.key)}
                    onChange={(event) =>
                      setText({ ...text, [field.key]: event.target.value })
                    }
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-col gap-3 rounded-md border border-border p-4">
              <p className="text-sm font-medium">Policies</p>

              <label className="flex flex-wrap items-center justify-between gap-2 text-sm">
                Attendance edit window (days)
                <Input
                  type="number"
                  min={0}
                  max={30}
                  className="w-24"
                  value={policyValue('attendanceEditWindowDays') ?? 0}
                  onChange={(event) =>
                    setPolicies({ ...policies, attendanceEditWindowDays: Number(event.target.value) })
                  }
                />
              </label>

              <label className="flex flex-wrap items-center justify-between gap-2 text-sm">
                Late fee grace period (days)
                <Input
                  type="number"
                  min={0}
                  max={60}
                  className="w-24"
                  value={policyValue('lateFeeGraceDays') ?? 0}
                  onChange={(event) =>
                    setPolicies({ ...policies, lateFeeGraceDays: Number(event.target.value) })
                  }
                />
              </label>

              <label className="flex flex-wrap items-center justify-between gap-2 text-sm">
                Library fine per day (Naira)
                <Input
                  type="number"
                  min={0}
                  className="w-24"
                  value={Number(policyValue('libraryFinePerDayKobo') ?? 0) / 100}
                  onChange={(event) =>
                    setPolicies({
                      ...policies,
                      libraryFinePerDayKobo: Math.round(Number(event.target.value) * 100),
                    })
                  }
                />
              </label>

              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={Boolean(policyValue('withholdResultsForUnpaidFees'))}
                  onChange={(event) =>
                    setPolicies({ ...policies, withholdResultsForUnpaidFees: event.target.checked })
                  }
                />
                Withhold results when fees are unpaid
              </label>
            </div>

            <div className="flex items-center gap-2">
              <Button type="submit" loading={save.isPending}>
                {save.isPending ? 'Saving...' : 'Save settings'}
              </Button>
              {save.isSuccess ? (
                <span className="text-sm text-muted-foreground">Saved.</span>
              ) : null}
            </div>

            {save.error ? (
              <p role="alert" className="text-sm text-destructive">
                {save.error instanceof ApiError ? save.error.message : 'Could not save'}
              </p>
            ) : null}
          </form>
        </CardContent>
      </Card>

      <RemarkBankCard />
      <ApiKeysCard />
    </div>
  );
}

type ApiKeyRow = {
  id: string;
  name: string;
  prefix: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
};

function ApiKeysCard() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [newKey, setNewKey] = useState<string | null>(null);

  const keys = useQuery({
    queryKey: ['api-keys'],
    queryFn: () => apiFetch<ApiKeyRow[]>('/api/api-keys'),
  });

  const create = useMutation({
    mutationFn: () =>
      apiFetch<{ key: string }>('/api/api-keys', {
        method: 'POST',
        body: JSON.stringify({ name }),
      }),
    onSuccess: (data) => {
      setNewKey(data.key);
      setName('');
      queryClient.invalidateQueries({ queryKey: ['api-keys'] });
    },
  });

  const revoke = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/api-keys/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['api-keys'] }),
  });

  const day = (value?: string | null) =>
    value ? new Date(value).toLocaleDateString('en-NG', { dateStyle: 'medium' }) : '-';

  return (
    <Card>
      <CardHeader>
        <CardTitle>API keys</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">
          Read-only access for integrations: send the key as{' '}
          <code className="font-mono text-xs">Authorization: Bearer &lt;key&gt;</code> to{' '}
          <code className="font-mono text-xs">/api/ext/students</code>,{' '}
          <code className="font-mono text-xs">/api/ext/classes</code> or{' '}
          <code className="font-mono text-xs">/api/ext/results</code>.
        </p>

        {newKey ? (
          <div className="rounded-md border border-primary/40 bg-primary/5 p-3 text-sm">
            <p className="font-medium">Copy this key now. It is shown once.</p>
            <p className="mt-1 break-all font-mono text-xs">{newKey}</p>
            <Button
              variant="ghost"
              className="mt-1 h-8 px-2 text-xs"
              onClick={() => setNewKey(null)}
            >
              Dismiss
            </Button>
          </div>
        ) : null}

        {(keys.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">No API keys yet.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border text-sm">
            {(keys.data ?? []).map((row) => (
              <li key={row.id} className="flex items-start justify-between gap-2 py-2">
                <div>
                  <p className="font-medium">
                    {row.name}
                    {row.revokedAt ? (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        revoked
                      </span>
                    ) : null}
                  </p>
                  <p className="font-mono text-xs text-muted-foreground">
                    {row.prefix}... · created {day(row.createdAt)} · last used{' '}
                    {day(row.lastUsedAt)}
                  </p>
                </div>
                {row.revokedAt ? null : (
                  <Button
                    variant="ghost"
                    className="h-9 px-3 text-xs"
                    onClick={() => revoke.mutate(row.id)}
                    loading={revoke.isPending}
                  >
                    Revoke
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}

        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            create.mutate();
          }}
        >
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium" htmlFor="api-key-name">
              Key name
            </label>
            <Input
              id="api-key-name"
              placeholder="e.g. Report integration"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <Button type="submit" disabled={name.trim().length < 2} loading={create.isPending}>
            Create key
          </Button>
          {create.error ? (
            <p role="alert" className="w-full text-sm text-destructive">
              {create.error instanceof ApiError ? create.error.message : 'Could not create'}
            </p>
          ) : null}
        </form>
      </CardContent>
    </Card>
  );
}

type RemarkRow = {
  id: string;
  scope: string;
  minAverage: number;
  maxAverage: number;
  remark: string;
};

function RemarkBankCard() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    scope: 'teacher',
    minAverage: '0',
    maxAverage: '100',
    remark: '',
  });

  const remarks = useQuery({
    queryKey: ['remark-bank'],
    queryFn: () => apiFetch<RemarkRow[]>('/api/remarks'),
  });

  const add = useMutation({
    mutationFn: () =>
      apiFetch('/api/remarks', {
        method: 'POST',
        body: JSON.stringify({
          scope: form.scope,
          minAverage: Number(form.minAverage),
          maxAverage: Number(form.maxAverage),
          remark: form.remark,
        }),
      }),
    onSuccess: () => {
      setForm({ ...form, remark: '' });
      queryClient.invalidateQueries({ queryKey: ['remark-bank'] });
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/remarks/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['remark-bank'] }),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Remark bank</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {(remarks.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No saved remarks. Add remarks by average range to reuse them on report cards.
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-border text-sm">
            {(remarks.data ?? []).map((row) => (
              <li key={row.id} className="flex items-start justify-between gap-2 py-2">
                <div>
                  <p className="font-medium">{row.remark}</p>
                  <p className="text-xs capitalize text-muted-foreground">
                    {row.scope} · average {row.minAverage}-{row.maxAverage}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete remark ${row.remark}`}
                  onClick={() => remove.mutate(row.id)}
                >
                  ×
                </Button>
              </li>
            ))}
          </ul>
        )}

        <form
          className="grid gap-3 sm:grid-cols-4"
          onSubmit={(event) => {
            event.preventDefault();
            add.mutate();
          }}
        >
          <select
            aria-label="Remark scope"
            className="h-11 rounded-md border border-border bg-card px-3 text-sm"
            value={form.scope}
            onChange={(event) => setForm({ ...form, scope: event.target.value })}
          >
            <option value="teacher">Class teacher</option>
            <option value="principal">Principal</option>
          </select>
          <Input
            aria-label="Minimum average"
            type="number"
            min={0}
            max={100}
            placeholder="Min avg"
            value={form.minAverage}
            onChange={(event) => setForm({ ...form, minAverage: event.target.value })}
          />
          <Input
            aria-label="Maximum average"
            type="number"
            min={0}
            max={100}
            placeholder="Max avg"
            value={form.maxAverage}
            onChange={(event) => setForm({ ...form, maxAverage: event.target.value })}
          />
          <Input
            aria-label="Remark"
            placeholder="e.g. An excellent result"
            value={form.remark}
            onChange={(event) => setForm({ ...form, remark: event.target.value })}
          />
          <div className="sm:col-span-4">
            <Button type="submit" disabled={!form.remark.trim()} loading={add.isPending}>
              Add remark
            </Button>
            {add.error ? (
              <p role="alert" className="mt-2 text-sm text-destructive">
                {add.error instanceof ApiError ? add.error.message : 'Could not save'}
              </p>
            ) : null}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

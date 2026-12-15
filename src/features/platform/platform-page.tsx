import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { ApiError, apiFetch } from '../../lib/api';
import { cn } from '../../lib/cn';

type PlatformSchool = {
  id: string;
  name: string;
  slug: string;
  plan: string;
  status: string;
  students: number;
  features: { feature: string; enabled: boolean }[];
};

const allFeatures = [
  'cbt',
  'fees',
  'parent_portal',
  'report_cards',
  'sms_notifications',
  'custom_branding',
];

export function PlatformPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    name: '',
    slug: '',
    plan: 'standard',
    adminName: '',
    adminEmail: '',
  });
  const [notice, setNotice] = useState<string | null>(null);

  const schools = useQuery({
    queryKey: ['platform-schools'],
    queryFn: () => apiFetch<PlatformSchool[]>('/api/platform/schools'),
  });
  const stats = useQuery({
    queryKey: ['platform-stats'],
    queryFn: () => apiFetch<{ schools: number; students: number }>('/api/platform/stats'),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['platform-schools'] });
    queryClient.invalidateQueries({ queryKey: ['platform-stats'] });
  };

  const create = useMutation({
    mutationFn: () =>
      apiFetch<{ admin: { tempPassword: string } }>('/api/platform/schools', {
        method: 'POST',
        body: JSON.stringify(form),
      }),
    onSuccess: (data) => {
      setNotice(`School created. Admin temp password: ${data.admin.tempPassword}`);
      setForm({ name: '', slug: '', plan: 'standard', adminName: '', adminEmail: '' });
      refresh();
    },
  });

  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) =>
      apiFetch(`/api/platform/schools/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: refresh,
  });

  const impersonate = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/platform/schools/${id}/impersonate`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Could not impersonate this school');
      return res.json().catch(() => null);
    },
    onSuccess: () => {
      window.location.href = '/admin';
    },
  });

  const toggleFeature = useMutation({
    mutationFn: ({
      id,
      feature,
      enabled,
    }: {
      id: string;
      feature: string;
      enabled: boolean;
    }) =>
      apiFetch(`/api/platform/schools/${id}/features`, {
        method: 'PATCH',
        body: JSON.stringify({ feature, enabled }),
      }),
    onSuccess: refresh,
  });

  const error = create.error ?? update.error ?? toggleFeature.error;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Platform</h1>
        <p className="text-muted-foreground">Tenants, plans and feature flags.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Schools</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-heading text-2xl font-semibold">{stats.data?.schools ?? '...'}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Students</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-heading text-2xl font-semibold">{stats.data?.students ?? '...'}</p>
          </CardContent>
        </Card>
      </div>

      {notice ? (
        <p role="status" className="rounded-md border border-border bg-muted px-4 py-3 text-sm">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error instanceof ApiError ? error.message : 'Something went wrong'}
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>New school</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-2 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              create.mutate();
            }}
          >
            <Input
              aria-label="School name"
              placeholder="School name"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              required
            />
            <Input
              aria-label="School slug"
              placeholder="school-slug"
              value={form.slug}
              onChange={(event) =>
                setForm({ ...form, slug: event.target.value.toLowerCase() })
              }
              required
            />
            <select
              aria-label="Plan"
              className="h-11 rounded-md border border-border bg-card px-3 text-sm capitalize"
              value={form.plan}
              onChange={(event) => setForm({ ...form, plan: event.target.value })}
            >
              <option value="starter">Starter</option>
              <option value="standard">Standard</option>
              <option value="premium">Premium</option>
            </select>
            <Input
              aria-label="Admin name"
              placeholder="Admin name"
              value={form.adminName}
              onChange={(event) => setForm({ ...form, adminName: event.target.value })}
              required
            />
            <Input
              aria-label="Admin email"
              type="email"
              placeholder="admin@school.com"
              value={form.adminEmail}
              onChange={(event) => setForm({ ...form, adminEmail: event.target.value })}
              required
            />
            <Button type="submit" disabled={create.isPending}>
              <Plus className="size-4" aria-hidden="true" />
              {create.isPending ? 'Creating...' : 'Create school'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-3">
        {(schools.data ?? []).map((school) => (
          <Card key={school.id}>
            <CardContent className="flex flex-col gap-3 pt-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium">{school.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {school.slug} · {school.students} students · {school.status}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={`Plan for ${school.name}`}
                    className="h-11 rounded-md border border-border bg-card px-3 text-sm capitalize"
                    value={school.plan}
                    onChange={(event) =>
                      update.mutate({ id: school.id, body: { plan: event.target.value } })
                    }
                  >
                    <option value="starter">Starter</option>
                    <option value="standard">Standard</option>
                    <option value="premium">Premium</option>
                  </select>
                  <Button
                    variant="secondary"
                    onClick={() =>
                      update.mutate({
                        id: school.id,
                        body: { status: school.status === 'active' ? 'suspended' : 'active' },
                      })
                    }
                  >
                    {school.status === 'active' ? 'Suspend' : 'Activate'}
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => impersonate.mutate(school.id)}
                    disabled={impersonate.isPending}
                  >
                    Impersonate
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {allFeatures.map((feature) => {
                  const enabled = school.features.find((row) => row.feature === feature)?.enabled;
                  return (
                    <button
                      key={feature}
                      type="button"
                      aria-pressed={Boolean(enabled)}
                      onClick={() =>
                        toggleFeature.mutate({
                          id: school.id,
                          feature,
                          enabled: !enabled,
                        })
                      }
                      className={cn(
                        'min-h-9 rounded-full border px-3 text-xs font-medium',
                        enabled
                          ? 'border-primary bg-primary text-on-primary'
                          : 'border-border text-muted-foreground hover:bg-muted',
                      )}
                    >
                      {feature.replaceAll('_', ' ')}
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

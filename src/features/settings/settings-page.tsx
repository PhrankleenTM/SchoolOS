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
              <Button type="submit" disabled={save.isPending}>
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
    </div>
  );
}

import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { ApiError, apiFetch } from '../../lib/api';
import { useConfig } from '../../lib/session';

type ClassLevel = { id: string; name: string };

const empty = {
  firstName: '',
  lastName: '',
  gender: '',
  dateOfBirth: '',
  classLevelId: '',
  guardianFirstName: '',
  guardianLastName: '',
  guardianPhone: '',
  guardianEmail: '',
  guardianRelationship: '',
  notes: '',
};

export function ApplyPage() {
  const { data: config } = useConfig();
  const [form, setForm] = useState(empty);

  const levels = useQuery({
    queryKey: ['public-class-levels'],
    queryFn: () => apiFetch<ClassLevel[]>('/api/public/class-levels'),
  });

  const submit = useMutation({
    mutationFn: () =>
      apiFetch<{ applicationNumber: string }>('/api/public/applications', {
        method: 'POST',
        body: JSON.stringify({
          firstName: form.firstName,
          lastName: form.lastName,
          ...(form.gender ? { gender: form.gender } : {}),
          ...(form.dateOfBirth ? { dateOfBirth: form.dateOfBirth } : {}),
          ...(form.classLevelId ? { classLevelId: form.classLevelId } : {}),
          ...(form.guardianFirstName ? { guardianFirstName: form.guardianFirstName } : {}),
          ...(form.guardianLastName ? { guardianLastName: form.guardianLastName } : {}),
          ...(form.guardianPhone ? { guardianPhone: form.guardianPhone } : {}),
          ...(form.guardianEmail ? { guardianEmail: form.guardianEmail } : {}),
          ...(form.guardianRelationship
            ? { guardianRelationship: form.guardianRelationship }
            : {}),
          ...(form.notes ? { notes: form.notes } : {}),
        }),
      }),
  });

  if (submit.data) {
    return (
      <main className="grid min-h-screen place-items-center bg-background px-4 py-10">
        <div className="w-full max-w-md rounded-lg border border-border bg-card p-6 text-center shadow-sm sm:p-8">
          <h1 className="font-heading text-2xl font-semibold">Application received</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Your application number is{' '}
            <strong className="font-mono">{submit.data.applicationNumber}</strong>. Keep it
            for follow-up with the school office.
          </p>
          <Link to="/login" className="mt-6 inline-block text-sm text-primary underline">
            Back to sign in
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="grid min-h-screen place-items-center bg-background px-4 py-10">
      <div className="animate-rise w-full max-w-2xl rounded-lg border border-border bg-card p-6 shadow-sm sm:p-8">
        <h1 className="font-heading text-2xl font-semibold">Apply for admission</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {config?.school?.name ?? 'Send an application to the school office'}
        </p>

        <form
          className="mt-6 grid gap-4 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            submit.mutate();
          }}
        >
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium" htmlFor="apply-first">
              First name
            </label>
            <Input
              id="apply-first"
              value={form.firstName}
              onChange={(event) => setForm({ ...form, firstName: event.target.value })}
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium" htmlFor="apply-last">
              Last name
            </label>
            <Input
              id="apply-last"
              value={form.lastName}
              onChange={(event) => setForm({ ...form, lastName: event.target.value })}
              required
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium" htmlFor="apply-gender">
              Gender
            </label>
            <select
              id="apply-gender"
              className="h-11 rounded-md border border-border bg-card px-3 text-sm"
              value={form.gender}
              onChange={(event) => setForm({ ...form, gender: event.target.value })}
            >
              <option value="">Not set</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium" htmlFor="apply-dob">
              Date of birth
            </label>
            <Input
              id="apply-dob"
              type="date"
              value={form.dateOfBirth}
              onChange={(event) => setForm({ ...form, dateOfBirth: event.target.value })}
            />
          </div>

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label className="text-sm font-medium" htmlFor="apply-level">
              Class applying for
            </label>
            <select
              id="apply-level"
              className="h-11 rounded-md border border-border bg-card px-3 text-sm"
              value={form.classLevelId}
              onChange={(event) => setForm({ ...form, classLevelId: event.target.value })}
            >
              <option value="">Not sure yet</option>
              {(levels.data ?? []).map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium" htmlFor="apply-g-first">
              Guardian first name
            </label>
            <Input
              id="apply-g-first"
              value={form.guardianFirstName}
              onChange={(event) =>
                setForm({ ...form, guardianFirstName: event.target.value })
              }
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium" htmlFor="apply-g-last">
              Guardian last name
            </label>
            <Input
              id="apply-g-last"
              value={form.guardianLastName}
              onChange={(event) =>
                setForm({ ...form, guardianLastName: event.target.value })
              }
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium" htmlFor="apply-g-phone">
              Guardian phone
            </label>
            <Input
              id="apply-g-phone"
              value={form.guardianPhone}
              onChange={(event) =>
                setForm({ ...form, guardianPhone: event.target.value })
              }
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium" htmlFor="apply-g-email">
              Guardian email
            </label>
            <Input
              id="apply-g-email"
              type="email"
              value={form.guardianEmail}
              onChange={(event) =>
                setForm({ ...form, guardianEmail: event.target.value })
              }
            />
          </div>
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label className="text-sm font-medium" htmlFor="apply-g-rel">
              Relationship to the child
            </label>
            <Input
              id="apply-g-rel"
              placeholder="Mother, father, uncle..."
              value={form.guardianRelationship}
              onChange={(event) =>
                setForm({ ...form, guardianRelationship: event.target.value })
              }
            />
          </div>

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label className="text-sm font-medium" htmlFor="apply-notes">
              Anything the school should know
            </label>
            <textarea
              id="apply-notes"
              className="min-h-24 w-full rounded-md border border-border bg-card p-3 text-sm"
              value={form.notes}
              onChange={(event) => setForm({ ...form, notes: event.target.value })}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <Button type="submit" disabled={submit.isPending}>
              {submit.isPending ? 'Submitting...' : 'Submit application'}
            </Button>
            <Link to="/login" className="text-sm text-muted-foreground underline">
              Cancel
            </Link>
          </div>

          {submit.error ? (
            <p role="alert" className="text-sm text-destructive sm:col-span-2">
              {submit.error instanceof ApiError
                ? submit.error.message
                : 'Could not submit the application'}
            </p>
          ) : null}
        </form>
      </div>
    </main>
  );
}

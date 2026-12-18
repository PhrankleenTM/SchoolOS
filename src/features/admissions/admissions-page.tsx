import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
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

type ClassLevel = { id: string; name: string };
type ClassRow = { id: string; name: string; levelName: string };
type Term = { id: string; name: string; isCurrent: boolean };

type Application = {
  id: string;
  applicationNumber: string;
  firstName: string;
  lastName: string;
  gender: string | null;
  dateOfBirth: string | null;
  guardianFirstName: string | null;
  guardianLastName: string | null;
  guardianPhone: string | null;
  guardianEmail: string | null;
  guardianRelationship: string | null;
  classLevelId: string | null;
  classLevelName: string | null;
  status: string;
  source: string | null;
  notes: string | null;
  studentId: string | null;
  createdAt: string;
};

const STATUSES = ['new', 'screening', 'offered', 'accepted', 'rejected', 'withdrawn'] as const;

export function AdmissionsPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [enrollingId, setEnrollingId] = useState<string | null>(null);
  const [enrollClassId, setEnrollClassId] = useState('');
  const [enrollInvoice, setEnrollInvoice] = useState(true);

  const [form, setForm] = useState({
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
    source: 'walk_in',
    notes: '',
  });

  const levels = useQuery({
    queryKey: ['class-levels'],
    queryFn: () => apiFetch<ClassLevel[]>('/api/academics/class-levels'),
  });
  const classes = useQuery({
    queryKey: ['classes'],
    queryFn: () => apiFetch<ClassRow[]>('/api/academics/classes'),
  });
  const terms = useQuery({
    queryKey: ['terms'],
    queryFn: () => apiFetch<Term[]>('/api/academics/terms'),
  });

  const applications = useQuery({
    queryKey: ['applications', status, search],
    queryFn: () => {
      const params = new URLSearchParams();
      if (status) params.set('status', status);
      if (search) params.set('search', search);
      return apiFetch<Application[]>(`/api/applications?${params.toString()}`);
    },
  });

  const currentTermId = terms.data?.find((term) => term.isCurrent)?.id;

  const create = useMutation({
    mutationFn: () =>
      apiFetch('/api/applications', {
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
          ...(form.source ? { source: form.source } : {}),
          ...(form.notes ? { notes: form.notes } : {}),
        }),
      }),
    onSuccess: () => {
      setForm({ ...form, firstName: '', lastName: '', guardianFirstName: '', guardianLastName: '', guardianPhone: '', guardianEmail: '', notes: '' });
      queryClient.invalidateQueries({ queryKey: ['applications'] });
    },
  });

  const setApplicationStatus = useMutation({
    mutationFn: ({ id, value }: { id: string; value: string }) =>
      apiFetch(`/api/applications/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: value }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['applications'] }),
  });

  const enroll = useMutation({
    mutationFn: (applicationId: string) =>
      apiFetch<{ tempPassword: string; user: { name: string; regNumber: string | null } }>(
        `/api/applications/${applicationId}/enroll`,
        {
          method: 'POST',
          body: JSON.stringify({
            ...(enrollClassId ? { classId: enrollClassId } : {}),
            ...(currentTermId ? { termId: currentTermId } : {}),
            createInvoice: enrollInvoice,
          }),
        },
      ),
    onSuccess: (data) => {
      setNotice(
        `${data.user.name} enrolled as ${data.user.regNumber}. Temporary password: ${data.tempPassword} (shown once)`,
      );
      setEnrollingId(null);
      setEnrollClassId('');
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      queryClient.invalidateQueries({ queryKey: ['students'] });
    },
  });

  const rows = applications.data ?? [];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Admissions</h1>
        <p className="text-muted-foreground">
          Track applicants from enquiry to enrollment.
        </p>
      </div>

      {notice ? (
        <p role="status" className="rounded-md border border-border bg-muted px-4 py-3 text-sm">
          {notice}
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>New application</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              create.mutate();
            }}
          >
            <Input aria-label="Applicant first name" placeholder="First name" value={form.firstName} onChange={(event) => setForm({ ...form, firstName: event.target.value })} required />
            <Input aria-label="Applicant last name" placeholder="Last name" value={form.lastName} onChange={(event) => setForm({ ...form, lastName: event.target.value })} required />
            <select aria-label="Applicant gender" className="h-11 rounded-md border border-border bg-card px-3 text-sm" value={form.gender} onChange={(event) => setForm({ ...form, gender: event.target.value })}>
              <option value="">Gender</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="other">Other</option>
            </select>
            <Input aria-label="Applicant date of birth" type="date" value={form.dateOfBirth} onChange={(event) => setForm({ ...form, dateOfBirth: event.target.value })} />
            <select aria-label="Class applied for" className="h-11 rounded-md border border-border bg-card px-3 text-sm" value={form.classLevelId} onChange={(event) => setForm({ ...form, classLevelId: event.target.value })}>
              <option value="">Class applied for</option>
              {(levels.data ?? []).map((row) => (
                <option key={row.id} value={row.id}>{row.name}</option>
              ))}
            </select>
            <Input aria-label="Source" placeholder="Source (walk-in, online...)" value={form.source} onChange={(event) => setForm({ ...form, source: event.target.value })} />
            <Input aria-label="Guardian first name" placeholder="Guardian first name" value={form.guardianFirstName} onChange={(event) => setForm({ ...form, guardianFirstName: event.target.value })} />
            <Input aria-label="Guardian last name" placeholder="Guardian last name" value={form.guardianLastName} onChange={(event) => setForm({ ...form, guardianLastName: event.target.value })} />
            <Input aria-label="Guardian phone" placeholder="Guardian phone" value={form.guardianPhone} onChange={(event) => setForm({ ...form, guardianPhone: event.target.value })} />
            <Input aria-label="Guardian email" type="email" placeholder="Guardian email" value={form.guardianEmail} onChange={(event) => setForm({ ...form, guardianEmail: event.target.value })} />
            <Input aria-label="Guardian relationship" placeholder="Relationship" value={form.guardianRelationship} onChange={(event) => setForm({ ...form, guardianRelationship: event.target.value })} />
            <Input aria-label="Application notes" placeholder="Notes" value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
            <div className="flex items-center gap-2 sm:col-span-2">
              <Button type="submit" disabled={!form.firstName || !form.lastName} loading={create.isPending}>
                <Plus className="size-4" aria-hidden="true" />
                {create.isPending ? 'Saving...' : 'Add application'}
              </Button>
              {create.error ? (
                <p role="alert" className="text-sm text-destructive">
                  {create.error instanceof ApiError ? create.error.message : 'Could not save'}
                </p>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Applications</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            <Input aria-label="Search applications" placeholder="Search name, number or phone" className="min-w-48 flex-1" value={search} onChange={(event) => setSearch(event.target.value)} />
            <select aria-label="Filter by status" className="h-11 rounded-md border border-border bg-card px-3 text-sm" value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="">All statuses</option>
              {STATUSES.map((value) => (
                <option key={value} value={value}>{value}</option>
              ))}
            </select>
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Applicant</TableHead>
                <TableHead>Class</TableHead>
                <TableHead>Guardian</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Enroll</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">No applications yet</TableCell>
                </TableRow>
              ) : (
                rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <p className="font-medium">{row.firstName} {row.lastName}</p>
                      <p className="font-mono text-xs text-muted-foreground">{row.applicationNumber}</p>
                    </TableCell>
                    <TableCell>{row.classLevelName ?? '-'}</TableCell>
                    <TableCell>
                      <p>{[row.guardianFirstName, row.guardianLastName].filter(Boolean).join(' ') || '-'}</p>
                      <p className="text-xs text-muted-foreground">{row.guardianPhone ?? row.guardianEmail ?? ''}</p>
                    </TableCell>
                    <TableCell>
                      <select aria-label={`Status for ${row.firstName} ${row.lastName}`} className="h-11 rounded-md border border-border bg-card px-2 text-sm" value={row.status} disabled={Boolean(row.studentId)} onChange={(event) => setApplicationStatus.mutate({ id: row.id, value: event.target.value })}>
                        {STATUSES.map((value) => (
                          <option key={value} value={value}>{value}</option>
                        ))}
                      </select>
                    </TableCell>
                    <TableCell className="text-right">
                      {row.studentId ? (
                        <span className="text-xs text-muted-foreground">Enrolled</span>
                      ) : enrollingId === row.id ? (
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <select aria-label="Class for enrollment" className="h-11 rounded-md border border-border bg-card px-2 text-sm" value={enrollClassId} onChange={(event) => setEnrollClassId(event.target.value)}>
                            <option value="">Select class</option>
                            {(classes.data ?? []).map((klass) => (
                              <option key={klass.id} value={klass.id}>{klass.levelName} {klass.name}</option>
                            ))}
                          </select>
                          <label className="flex items-center gap-1 text-xs">
                            <input type="checkbox" checked={enrollInvoice} onChange={(event) => setEnrollInvoice(event.target.checked)} />
                            Invoice
                          </label>
                          <Button variant="secondary" onClick={() => enroll.mutate(row.id)} disabled={!enrollClassId} loading={enroll.isPending}>
                            {enroll.isPending ? 'Enrolling...' : 'Confirm'}
                          </Button>
                        </div>
                      ) : (
                        <Button variant="ghost" onClick={() => { setEnrollingId(row.id); setEnrollClassId(''); setNotice(null); }}>
                          Enroll
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          {enroll.error ? (
            <p role="alert" className="text-sm text-destructive">
              {enroll.error instanceof ApiError ? enroll.error.message : 'Could not enroll'}
            </p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

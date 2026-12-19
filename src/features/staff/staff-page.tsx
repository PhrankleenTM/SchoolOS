import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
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
import { hasAnyRole, useSession } from '../../lib/session';
import { useDebounced } from '../../lib/use-debounced';

type StaffRow = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: string;
  designation: string | null;
  employeeNumber: string | null;
  dateHired: string | null;
};

type StaffList = { rows: StaffRow[]; total: number };

type StaffForm = {
  name: string;
  email: string;
  phone: string;
  role: string;
  designation: string;
  employeeNumber: string;
  dateHired: string;
};

const emptyForm: StaffForm = {
  name: '',
  email: '',
  phone: '',
  role: 'teacher',
  designation: '',
  employeeNumber: '',
  dateHired: '',
};

const roleLabels = ROLE_LABELS;

function toPayload(form: StaffForm) {
  return {
    name: form.name,
    email: form.email,
    ...(form.phone ? { phone: form.phone } : {}),
    role: form.role,
    ...(form.designation ? { designation: form.designation } : {}),
    ...(form.employeeNumber ? { employeeNumber: form.employeeNumber } : {}),
    ...(form.dateHired ? { dateHired: form.dateHired } : {}),
  };
}

export function StaffPage() {
  const { data: session } = useSession();
  const canManage = hasAnyRole(session?.user, ['school_admin']);
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounced(search);
  const [role, setRole] = useState('');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<StaffForm>(emptyForm);
  const [notice, setNotice] = useState<string | null>(null);

  const params = new URLSearchParams({ page: String(page), pageSize: '10' });
  if (debouncedSearch) params.set('search', debouncedSearch);
  if (role) params.set('role', role);

  const staff = useQuery({
    queryKey: ['staff', debouncedSearch, role, page],
    queryFn: () => apiFetch<StaffList>(`/api/staff?${params.toString()}`),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['staff'] });

  const create = useMutation({
    mutationFn: () =>
      apiFetch<{ tempPassword: string }>('/api/staff', {
        method: 'POST',
        body: JSON.stringify(toPayload(form)),
      }),
    onSuccess: (data) => {
      setNotice(`Temporary password: ${data.tempPassword} (shown once)`);
      setForm(emptyForm);
      setFormOpen(false);
      refresh();
    },
  });

  const update = useMutation({
    mutationFn: () =>
      apiFetch(`/api/staff/${editingId}`, {
        method: 'PATCH',
        body: JSON.stringify(toPayload(form)),
      }),
    onSuccess: () => {
      setForm(emptyForm);
      setEditingId(null);
      setFormOpen(false);
      refresh();
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/staff/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  const error = create.error ?? update.error ?? remove.error;
  const totalPages = Math.max(1, Math.ceil((staff.data?.total ?? 0) / 10));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold">Staff</h1>
          <p className="text-muted-foreground">{staff.data?.total ?? 0} staff members.</p>
        </div>
        {canManage ? (
          <Button
            onClick={() => {
              setEditingId(null);
              setForm(emptyForm);
              setFormOpen((open) => !open);
            }}
          >
            <Plus className="size-4" aria-hidden="true" />
            Add staff
          </Button>
        ) : null}
      </div>

      {notice ? (
        <p
          role="status"
          className="rounded-md border border-border bg-muted px-4 py-3 text-sm font-medium"
        >
          {notice}
        </p>
      ) : null}

      {formOpen && canManage ? (
        <Card>
          <CardHeader>
            <CardTitle>{editingId ? 'Edit staff' : 'New staff member'}</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="grid gap-4 sm:grid-cols-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (editingId) update.mutate();
                else create.mutate();
              }}
            >
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium" htmlFor="staff-name">
                  Full name
                </label>
                <Input
                  id="staff-name"
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  required
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium" htmlFor="staff-email">
                  Email
                </label>
                <Input
                  id="staff-email"
                  type="email"
                  value={form.email}
                  onChange={(event) => setForm({ ...form, email: event.target.value })}
                  required
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium" htmlFor="staff-phone">
                  Phone
                </label>
                <Input
                  id="staff-phone"
                  value={form.phone}
                  onChange={(event) => setForm({ ...form, phone: event.target.value })}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium" htmlFor="staff-role">
                  Role
                </label>
                <select
                  id="staff-role"
                  className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                  value={form.role}
                  onChange={(event) =>
                    setForm({ ...form, role: event.target.value as StaffForm['role'] })
                  }
                >
                  <option value="">Select role</option>
                  {STAFF_ROLE_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {ROLE_LABELS[value]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium" htmlFor="staff-designation">
                  Designation
                </label>
                <Input
                  id="staff-designation"
                  value={form.designation}
                  onChange={(event) => setForm({ ...form, designation: event.target.value })}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium" htmlFor="staff-employee">
                  Employee number
                </label>
                <Input
                  id="staff-employee"
                  value={form.employeeNumber}
                  onChange={(event) => setForm({ ...form, employeeNumber: event.target.value })}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium" htmlFor="staff-hired">
                  Date hired
                </label>
                <Input
                  id="staff-hired"
                  type="date"
                  value={form.dateHired}
                  onChange={(event) => setForm({ ...form, dateHired: event.target.value })}
                />
              </div>

              <div className="flex items-center gap-2 sm:col-span-2">
                <Button type="submit" loading={create.isPending || update.isPending}>
                  {editingId ? 'Save changes' : 'Create staff'}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setFormOpen(false);
                    setEditingId(null);
                    setForm(emptyForm);
                  }}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="flex flex-col gap-4 pt-6">
          <div className="flex flex-wrap gap-2">
            <Input
              aria-label="Search staff"
              placeholder="Search name or email"
              className="min-w-48 flex-1"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
            <select
              aria-label="Filter by role"
              className="h-11 rounded-md border border-border bg-card px-3 text-sm"
              value={role}
              onChange={(event) => {
                setRole(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All roles</option>
              {STAFF_ROLE_OPTIONS.map((value) => (
                <option key={value} value={value}>
                  {ROLE_LABELS[value]}
                </option>
              ))}
            </select>
          </div>

          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error instanceof ApiError ? error.message : 'Something went wrong'}
            </p>
          ) : null}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Staff</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Designation</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(staff.data?.rows ?? []).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground">
                    No staff found
                  </TableCell>
                </TableRow>
              ) : (
                staff.data?.rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <Link to={`/admin/staff/${row.id}`} className="font-medium hover:underline">
                        {row.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {row.email ?? row.phone ?? 'No contact'}
                      </p>
                    </TableCell>
                    <TableCell>{roleLabels[row.role] ?? row.role}</TableCell>
                    <TableCell>{row.designation ?? 'None'}</TableCell>
                    <TableCell className="text-right">
                      {canManage ? (
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Edit ${row.name}`}
                            onClick={() => {
                              setEditingId(row.id);
                              setForm({
                                name: row.name,
                                email: row.email ?? '',
                                phone: row.phone ?? '',
                                role: row.role as StaffForm['role'],
                                designation: row.designation ?? '',
                                employeeNumber: row.employeeNumber ?? '',
                                dateHired: row.dateHired ?? '',
                              });
                              setFormOpen(true);
                            }}
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Delete ${row.name}`}
                            onClick={() => remove.mutate(row.id)}
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>

          <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((current) => current - 1)}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                disabled={page >= totalPages}
                onClick={() => setPage((current) => current + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

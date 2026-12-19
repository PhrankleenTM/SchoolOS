import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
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
import { effectiveRoles, hasAnyRole, useSession } from '../../lib/session';
import { isTeacherScoped } from '../../lib/roles';
import { useDebounced } from '../../lib/use-debounced';

type StudentRow = {
  id: string;
  name: string;
  regNumber: string | null;
  status: string;
  className: string | null;
  levelName: string | null;
  classId: string | null;
  gender: string | null;
  dateOfBirth: string | null;
  phone: string | null;
  email: string | null;
};

type StudentList = { rows: StudentRow[]; total: number };
type ClassRow = { id: string; name: string; levelName: string };

type ImportResult = {
  imported: number;
  errors: { row: number; message: string }[];
  credentials?: { name: string; regNumber: string; tempPassword: string }[];
};

type StudentForm = {
  name: string;
  regNumber: string;
  classId: string;
  gender: string;
  dateOfBirth: string;
  admissionDate: string;
  phone: string;
  email: string;
  guardianFirstName: string;
  guardianLastName: string;
  guardianPhone: string;
  guardianRelationship: string;
  createInvoice: boolean;
};

const emptyForm: StudentForm = {
  name: '',
  regNumber: '',
  classId: '',
  gender: '',
  dateOfBirth: '',
  admissionDate: '',
  phone: '',
  email: '',
  guardianFirstName: '',
  guardianLastName: '',
  guardianPhone: '',
  guardianRelationship: '',
  createInvoice: false,
};

function toPayload(form: StudentForm, includeRegNumber: boolean) {
  return {
    name: form.name,
    ...(includeRegNumber && form.regNumber ? { regNumber: form.regNumber } : {}),
    ...(form.classId ? { classId: form.classId } : {}),
    ...(form.gender ? { gender: form.gender } : {}),
    ...(form.dateOfBirth ? { dateOfBirth: form.dateOfBirth } : {}),
    ...(form.admissionDate ? { admissionDate: form.admissionDate } : {}),
    ...(form.phone ? { phone: form.phone } : {}),
    ...(form.email ? { email: form.email } : {}),
  };
}

function toCreatePayload(form: StudentForm) {
  return {
    ...toPayload(form, true),
    ...(form.guardianFirstName && form.guardianLastName
      ? {
          guardians: [
            {
              firstName: form.guardianFirstName,
              lastName: form.guardianLastName,
              ...(form.guardianPhone ? { phone: form.guardianPhone } : {}),
              ...(form.guardianRelationship
                ? { relationship: form.guardianRelationship }
                : {}),
              isPrimary: true,
            },
          ],
        }
      : {}),
    ...(form.createInvoice ? { createInvoice: true } : {}),
  };
}

type CreateResult = {
  tempPassword: string;
  invoice: { invoiceNumber: string; totalKobo: number; created: boolean } | null;
};

export function StudentsPage() {
  const { data: session } = useSession();
  const canManage = hasAnyRole(session?.user, ['school_admin']);
  const isTeacher = isTeacherScoped(effectiveRoles(session?.user));
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounced(search);
  const [classId, setClassId] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<StudentForm>(emptyForm);
  const [notice, setNotice] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [importResult, setImportResult] = useState<ImportResult | null>(null);

  const classes = useQuery({
    queryKey: ['classes'],
    queryFn: () => apiFetch<ClassRow[]>('/api/academics/classes'),
  });

  const effectiveClassId = classId || (isTeacher ? (classes.data?.[0]?.id ?? '') : '');

  const params = new URLSearchParams({ page: String(page), pageSize: '10' });
  if (debouncedSearch) params.set('search', debouncedSearch);
  if (effectiveClassId) params.set('classId', effectiveClassId);
  if (status) params.set('status', status);

  const students = useQuery({
    queryKey: ['students', debouncedSearch, effectiveClassId, status, page],
    queryFn: () => apiFetch<StudentList>(`/api/students?${params.toString()}`),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['students'] });
    queryClient.invalidateQueries({ queryKey: ['me'] });
  };

  const create = useMutation({
    mutationFn: (values: StudentForm) =>
      apiFetch<CreateResult>('/api/students', {
        method: 'POST',
        body: JSON.stringify(toCreatePayload(values)),
      }),
    onSuccess: (data, values) => {
      const invoiceNote = data.invoice
        ? ` · ${data.invoice.created ? 'Term invoice' : 'Existing invoice'} ${data.invoice.invoiceNumber} (₦${(data.invoice.totalKobo / 100).toLocaleString()})`
        : values.createInvoice
          ? ' · No invoice created: no fee structure for this class level and term.'
          : '';
      setNotice(`Temporary password: ${data.tempPassword} (shown once)${invoiceNote}`);
      setForm(emptyForm);
      setFormOpen(false);
      refresh();
    },
  });

  const update = useMutation({
    mutationFn: () =>
      apiFetch(`/api/students/${editingId}`, {
        method: 'PATCH',
        body: JSON.stringify(toPayload(form, false)),
      }),
    onSuccess: () => {
      setForm(emptyForm);
      setEditingId(null);
      setFormOpen(false);
      refresh();
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/students/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  const importStudents = useMutation({
    mutationFn: () =>
      apiFetch<ImportResult>('/api/students/import', {
        method: 'POST',
        body: JSON.stringify({ csv: csvText }),
      }),
    onSuccess: (data) => {
      setImportResult(data);
      if (data.imported > 0) {
        setCsvText('');
        refresh();
      }
    },
  });

  const importErrors: { row: number; message: string }[] =
    importResult?.errors ??
    (importStudents.error instanceof ApiError
      ? ((importStudents.error.details as {
          errors?: { row: number; message: string }[];
        } | null)?.errors ?? [])
      : []);

  const error = create.error ?? update.error ?? remove.error;
  const totalPages = Math.max(1, Math.ceil((students.data?.total ?? 0) / 10));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold">Students</h1>
          <p className="text-muted-foreground">
            {students.data?.total ?? 0} students in this school.
          </p>
        </div>
        {canManage ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => navigate('/admin/students/slips')}>
              Print slips
            </Button>
            <Button variant="secondary" onClick={() => setImportOpen((open) => !open)}>
              <Upload className="size-4" aria-hidden="true" />
              Import CSV
            </Button>
            <Button
              onClick={() => {
                setEditingId(null);
                setForm(emptyForm);
                setFormOpen((open) => !open);
              }}
            >
              <Plus className="size-4" aria-hidden="true" />
              Add student
            </Button>
          </div>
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

      {importOpen && canManage ? (
        <Card>
          <CardHeader>
            <CardTitle>Import students from CSV</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <a
                className="text-primary underline"
                href="/api/students/import/template"
                download
              >
                Download template
              </a>
              <span className="text-muted-foreground">
                Columns: name, regNumber, class, gender, dateOfBirth, admissionDate, phone,
                email
              </span>
            </div>

            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium" htmlFor="csv-file">
                Choose a CSV file
              </label>
              <input
                id="csv-file"
                type="file"
                accept=".csv,text/csv"
                className="text-sm file:mr-3 file:inline-flex file:h-11 file:cursor-pointer file:items-center file:rounded-md file:border file:border-border file:bg-card file:px-4 file:text-sm file:font-medium file:text-card-foreground hover:file:bg-muted"
                onChange={async (event) => {
                  const file = event.target.files?.[0];
                  if (file) setCsvText(await file.text());
                }}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium" htmlFor="csv-text">
                Or paste CSV
              </label>
              <textarea
                id="csv-text"
                className="min-h-32 w-full rounded-md border border-border bg-card p-3 font-mono text-xs"
                value={csvText}
                onChange={(event) => setCsvText(event.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                onClick={() => {
                  setImportResult(null);
                  importStudents.mutate();
                }}
                disabled={!csvText.trim()} loading={importStudents.isPending}
              >
                {importStudents.isPending ? 'Importing...' : 'Import students'}
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setImportOpen(false);
                  setImportResult(null);
                  setCsvText('');
                }}
              >
                Close
              </Button>
            </div>

            {importErrors.length > 0 ? (
              <div className="rounded-md border border-destructive/40 bg-destructive/5 p-4">
                <p className="text-sm font-medium text-destructive">
                  Fix these rows and try again. Nothing was imported.
                </p>
                <ul className="mt-2 list-disc pl-5 text-sm">
                  {importErrors.map((item, index) => (
                    <li key={`${item.row}-${index}`}>
                      Row {item.row}: {item.message}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {importResult && importResult.imported > 0 ? (
              <div className="rounded-md border border-border bg-muted p-4">
                <p className="text-sm font-medium">
                  Imported {importResult.imported} students. Credentials are shown once:
                </p>
                <div className="mt-2 max-h-64 overflow-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Reg number</TableHead>
                        <TableHead>Temp password</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {importResult.credentials?.map((row) => (
                        <TableRow key={row.regNumber}>
                          <TableCell>{row.name}</TableCell>
                          <TableCell className="font-mono text-xs">{row.regNumber}</TableCell>
                          <TableCell className="font-mono text-xs">{row.tempPassword}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {formOpen && canManage ? (
        <Card>
          <CardHeader>
            <CardTitle>{editingId ? 'Edit student' : 'New student'}</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="grid gap-4 sm:grid-cols-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (editingId) update.mutate();
                else create.mutate(form);
              }}
            >
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <label className="text-sm font-medium" htmlFor="student-name">
                  Full name
                </label>
                <Input
                  id="student-name"
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  required
                />
              </div>

              {!editingId ? (
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium" htmlFor="student-reg">
                    Registration number (optional, auto-generated)
                  </label>
                  <Input
                    id="student-reg"
                    value={form.regNumber}
                    onChange={(event) => setForm({ ...form, regNumber: event.target.value })}
                  />
                </div>
              ) : null}

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium" htmlFor="student-class">
                  Class
                </label>
                <select
                  id="student-class"
                  className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                  value={form.classId}
                  onChange={(event) => setForm({ ...form, classId: event.target.value })}
                >
                  <option value="">Unassigned</option>
                  {(classes.data ?? []).map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.levelName} {row.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium" htmlFor="student-gender">
                  Gender
                </label>
                <select
                  id="student-gender"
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
                <label className="text-sm font-medium" htmlFor="student-dob">
                  Date of birth
                </label>
                <Input
                  id="student-dob"
                  type="date"
                  value={form.dateOfBirth}
                  onChange={(event) => setForm({ ...form, dateOfBirth: event.target.value })}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium" htmlFor="student-admission">
                  Admission date
                </label>
                <Input
                  id="student-admission"
                  type="date"
                  value={form.admissionDate}
                  onChange={(event) => setForm({ ...form, admissionDate: event.target.value })}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium" htmlFor="student-phone">
                  Phone
                </label>
                <Input
                  id="student-phone"
                  value={form.phone}
                  onChange={(event) => setForm({ ...form, phone: event.target.value })}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium" htmlFor="student-email">
                  Email
                </label>
                <Input
                  id="student-email"
                  type="email"
                  value={form.email}
                  onChange={(event) => setForm({ ...form, email: event.target.value })}
                />
              </div>

              {!editingId ? (
                <>
                  <div className="sm:col-span-2">
                    <h3 className="font-heading text-base font-semibold">Guardian</h3>
                    <p className="text-sm text-muted-foreground">
                      Optional. Linked to the student on enrollment.
                    </p>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium" htmlFor="guardian-first">
                      Guardian first name
                    </label>
                    <Input
                      id="guardian-first"
                      value={form.guardianFirstName}
                      onChange={(event) =>
                        setForm({ ...form, guardianFirstName: event.target.value })
                      }
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium" htmlFor="guardian-last">
                      Guardian last name
                    </label>
                    <Input
                      id="guardian-last"
                      value={form.guardianLastName}
                      onChange={(event) =>
                        setForm({ ...form, guardianLastName: event.target.value })
                      }
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium" htmlFor="guardian-phone">
                      Guardian phone
                    </label>
                    <Input
                      id="guardian-phone"
                      value={form.guardianPhone}
                      onChange={(event) =>
                        setForm({ ...form, guardianPhone: event.target.value })
                      }
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium" htmlFor="guardian-relationship">
                      Relationship
                    </label>
                    <Input
                      id="guardian-relationship"
                      placeholder="Mother, father, uncle..."
                      value={form.guardianRelationship}
                      onChange={(event) =>
                        setForm({ ...form, guardianRelationship: event.target.value })
                      }
                    />
                  </div>

                  <label className="flex items-center gap-2 text-sm sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={form.createInvoice}
                      onChange={(event) =>
                        setForm({ ...form, createInvoice: event.target.checked })
                      }
                    />
                    Create this term&apos;s invoice from the class fee structure
                  </label>
                </>
              ) : null}

              <div className="flex items-center gap-2 sm:col-span-2">
                <Button type="submit" loading={create.isPending || update.isPending}>
                  {editingId ? 'Save changes' : 'Create student'}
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
              aria-label="Search students"
              placeholder="Search name or reg number"
              className="min-w-48 flex-1"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
            <select
              aria-label="Filter by class"
              className="h-11 rounded-md border border-border bg-card px-3 text-sm"
              value={effectiveClassId}
              onChange={(event) => {
                setClassId(event.target.value);
                setPage(1);
              }}
            >
              {isTeacher ? null : <option value="">All classes</option>}
              {isTeacher && (classes.data ?? []).length === 0 ? (
                <option value="">No classes assigned</option>
              ) : null}
              {(classes.data ?? []).map((row) => (
                <option key={row.id} value={row.id}>
                  {row.levelName} {row.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by status"
              className="h-11 rounded-md border border-border bg-card px-3 text-sm"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="graduated">Graduated</option>
              <option value="withdrawn">Withdrawn</option>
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
                <TableHead>Student</TableHead>
                <TableHead>Class</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(students.data?.rows ?? []).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground">
                    No students found
                  </TableCell>
                </TableRow>
              ) : (
                students.data?.rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <Link
                        to={`/admin/students/${row.id}`}
                        className="font-medium hover:underline"
                      >
                        {row.name}
                      </Link>
                      <p className="font-mono text-xs text-muted-foreground">
                        {row.regNumber ?? 'No reg number'}
                      </p>
                    </TableCell>
                    <TableCell>
                      {row.levelName && row.className
                        ? `${row.levelName} ${row.className}`
                        : 'Unassigned'}
                    </TableCell>
                    <TableCell className="capitalize">{row.status}</TableCell>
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
                                regNumber: row.regNumber ?? '',
                                classId: row.classId ?? '',
                                gender: row.gender ?? '',
                                dateOfBirth: row.dateOfBirth ?? '',
                                admissionDate: '',
                                phone: row.phone ?? '',
                                email: row.email ?? '',
                                guardianFirstName: '',
                                guardianLastName: '',
                                guardianPhone: '',
                                guardianRelationship: '',
                                createInvoice: false,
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

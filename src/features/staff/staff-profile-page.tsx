import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  ArrowLeft,
  BookOpen,
  CalendarCheck,
  ClipboardList,
  Trash2,
  Users,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table';
import { apiFetch } from '../../lib/api';
import { cn } from '../../lib/cn';
import { ROLE_LABELS, STAFF_ROLE_OPTIONS } from '../../lib/roles';
import { hasAnyRole, useSession } from '../../lib/session';

type Statement = {
  profile: {
    id: string;
    userId: string;
    name: string;
    email: string | null;
    phone: string | null;
    role: string;
    status: string;
    lastLoginAt: string | null;
    joinedAt: string;
    designation: string | null;
    employeeNumber: string | null;
    dateHired: string | null;
  };
  roles: string[];
  extraRoles: { id: string; role: string }[];
  stats: {
    assignments: number;
    classes: number;
    scoresEntered: number;
    attendanceMarked: number;
    examsCreated: number;
  };
  assignments: {
    id: string;
    classId: string;
    className: string;
    levelName: string;
    subjectName: string;
    termName: string;
    termIsCurrent: boolean;
    status: string;
  }[];
  activity: { id: string; action: string; entity: string | null; createdAt: string }[];
};

const TABS = ['Overview', 'Teaching', 'Activity'] as const;
type Tab = (typeof TABS)[number];

const day = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString('en-NG', { dateStyle: 'medium' }) : '-';

function Stat({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string | number;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-center gap-2 text-muted-foreground">
        {icon}
        <span className="text-xs font-medium uppercase tracking-wide">{label}</span>
      </div>
      <p className="mt-2 font-heading text-xl font-semibold">{value}</p>
    </div>
  );
}

export function StaffProfilePage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const canAssign = hasAnyRole(session?.user, [
    'dean_of_studies',
    'principal',
    'school_admin',
    'super_admin',
  ]);
  const canApprove = hasAnyRole(session?.user, ['principal', 'school_admin', 'super_admin']);
  const canManageRoles = hasAnyRole(session?.user, [
    'super_admin',
    'school_admin',
    'principal',
    'vice_principal',
  ]);
  const [tab, setTab] = useState<Tab>('Overview');
  const [assignClassId, setAssignClassId] = useState('');
  const [assignSubjectId, setAssignSubjectId] = useState('');
  const [assignTermId, setAssignTermId] = useState('');
  const [roleDraft, setRoleDraft] = useState('');
  const [addRoleDraft, setAddRoleDraft] = useState('');

  const classes = useQuery({
    queryKey: ['classes'],
    queryFn: () =>
      apiFetch<{ id: string; name: string; levelName: string }[]>('/api/academics/classes'),
  });
  const subjects = useQuery({
    queryKey: ['subjects'],
    queryFn: () => apiFetch<{ id: string; name: string }[]>('/api/academics/subjects'),
  });
  const terms = useQuery({
    queryKey: ['terms'],
    queryFn: () => apiFetch<{ id: string; name: string; isCurrent: boolean }[]>(
      '/api/academics/terms',
    ),
  });

  const effectiveTermId =
    assignTermId || terms.data?.find((term) => term.isCurrent)?.id || terms.data?.[0]?.id || '';

  const addAssignment = useMutation({
    mutationFn: () =>
      apiFetch(`/api/staff/${id}/assignments`, {
        method: 'POST',
        body: JSON.stringify({
          classId: assignClassId,
          subjectId: assignSubjectId,
          termId: effectiveTermId,
        }),
      }),
    onSuccess: () => {
      setAssignClassId('');
      setAssignSubjectId('');
      queryClient.invalidateQueries({ queryKey: ['staff-statement', id] });
    },
  });

  const removeAssignment = useMutation({
    mutationFn: (assignmentId: string) =>
      apiFetch(`/api/staff/assignments/${assignmentId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['staff-statement', id] }),
  });

  const decideAssignment = useMutation({
    mutationFn: ({ assignmentId, status }: { assignmentId: string; status: string }) =>
      apiFetch(`/api/staff/assignments/${assignmentId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['staff-statement', id] }),
  });

  const updateRole = useMutation({
    mutationFn: (value: string) =>
      apiFetch(`/api/staff/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ role: value }),
      }),
    onSuccess: () => {
      setRoleDraft('');
      queryClient.invalidateQueries({ queryKey: ['staff-statement', id] });
      queryClient.invalidateQueries({ queryKey: ['staff'] });
    },
  });

  const addRole = useMutation({
    mutationFn: (value: string) =>
      apiFetch(`/api/staff/${id}/roles`, {
        method: 'POST',
        body: JSON.stringify({ role: value }),
      }),
    onSuccess: () => {
      setAddRoleDraft('');
      queryClient.invalidateQueries({ queryKey: ['staff-statement', id] });
      queryClient.invalidateQueries({ queryKey: ['staff'] });
      queryClient.invalidateQueries({ queryKey: ['session'] });
    },
  });

  const removeRole = useMutation({
    mutationFn: (value: string) =>
      apiFetch(`/api/staff/${id}/roles/${value}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['staff-statement', id] });
      queryClient.invalidateQueries({ queryKey: ['staff'] });
      queryClient.invalidateQueries({ queryKey: ['session'] });
    },
  });

  const { data, isLoading, error } = useQuery({
    queryKey: ['staff-statement', id],
    queryFn: () => apiFetch<Statement>(`/api/staff/${id}/statement`),
    enabled: Boolean(id),
  });

  if (isLoading) {
    return <p className="p-6 text-sm text-muted-foreground">Loading staff member...</p>;
  }
  if (error || !data) {
    return (
      <p className="p-6 text-sm text-muted-foreground">
        This staff member could not be loaded. They may have been removed.
      </p>
    );
  }

  const { profile, stats, assignments, activity } = data;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          to="/admin/staff"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to staff
        </Link>
        <h1 className="mt-1 font-heading text-2xl font-semibold">{profile.name}</h1>
        <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
          <span>{ROLE_LABELS[profile.role] ?? profile.role}</span>
          <span aria-hidden="true">·</span>
          <span className="capitalize">{profile.status}</span>
          {profile.designation ? (
            <>
              <span aria-hidden="true">·</span>
              <span>{profile.designation}</span>
            </>
          ) : null}
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Staff sections"
        className="flex flex-wrap gap-1 rounded-lg border border-border bg-card p-1"
      >
        {TABS.map((item) => (
          <button
            key={item}
            role="tab"
            type="button"
            aria-selected={tab === item}
            onClick={() => setTab(item)}
            className={cn(
              'rounded-md px-3 py-2 text-sm font-medium transition-colors',
              tab === item
                ? 'bg-primary text-on-primary'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            {item}
          </button>
        ))}
      </div>

      {tab === 'Overview' ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Stat
              icon={<BookOpen className="size-4" aria-hidden="true" />}
              label="Subjects"
              value={stats.assignments}
            />
            <Stat
              icon={<Users className="size-4" aria-hidden="true" />}
              label="Classes"
              value={stats.classes}
            />
            <Stat
              icon={<ClipboardList className="size-4" aria-hidden="true" />}
              label="Scores entered"
              value={stats.scoresEntered}
            />
            <Stat
              icon={<CalendarCheck className="size-4" aria-hidden="true" />}
              label="Registers marked"
              value={stats.attendanceMarked}
            />
            <Stat
              icon={<Activity className="size-4" aria-hidden="true" />}
              label="Exams created"
              value={stats.examsCreated}
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Profile</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm sm:grid-cols-2">
              <p>
                <span className="text-muted-foreground">Email: </span>
                {profile.email ?? '-'}
              </p>
              <p>
                <span className="text-muted-foreground">Phone: </span>
                {profile.phone ?? '-'}
              </p>
              <p>
                <span className="text-muted-foreground">Employee number: </span>
                {profile.employeeNumber ?? '-'}
              </p>
              <p>
                <span className="text-muted-foreground">Date hired: </span>
                {day(profile.dateHired)}
              </p>
              <p>
                <span className="text-muted-foreground">Joined: </span>
                {day(profile.joinedAt)}
              </p>
              <p>
                <span className="text-muted-foreground">Last login: </span>
                {profile.lastLoginAt ? new Date(profile.lastLoginAt).toLocaleString() : '-'}
              </p>
            </CardContent>
          </Card>

          {canManageRoles ? (
            <Card>
              <CardHeader>
                <CardTitle>Role and access</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div className="flex flex-wrap gap-2">
                  {data.roles.map((value) => {
                    const isPrimary = value === profile.role;
                    return (
                      <span
                        key={value}
                        className="inline-flex items-center gap-2 rounded-full border border-border bg-muted px-3 py-1 text-sm"
                      >
                        {ROLE_LABELS[value] ?? value}
                        {isPrimary ? (
                          <span className="text-xs text-muted-foreground">Primary</span>
                        ) : (
                          <button
                            type="button"
                            className="text-muted-foreground transition-colors hover:text-destructive"
                            aria-label={`Remove ${ROLE_LABELS[value] ?? value} role`}
                            title="Remove role"
                            onClick={() => removeRole.mutate(value)}
                            disabled={removeRole.isPending}
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </span>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-end gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium" htmlFor="staff-role-edit">
                      Primary role
                    </label>
                    <select
                      id="staff-role-edit"
                      className="h-11 min-w-48 rounded-md border border-border bg-card px-3 text-sm"
                      value={roleDraft || profile.role}
                      onChange={(event) => setRoleDraft(event.target.value)}
                    >
                      {STAFF_ROLE_OPTIONS.map((value) => (
                        <option key={value} value={value}>
                          {ROLE_LABELS[value] ?? value}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Button
                    onClick={() => updateRole.mutate(roleDraft || profile.role)}
                    loading={updateRole.isPending}
                    disabled={(roleDraft || profile.role) === profile.role}
                  >
                    Save primary
                  </Button>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium" htmlFor="staff-role-add">
                      Add role
                    </label>
                    <select
                      id="staff-role-add"
                      className="h-11 min-w-48 rounded-md border border-border bg-card px-3 text-sm"
                      value={addRoleDraft}
                      onChange={(event) => setAddRoleDraft(event.target.value)}
                    >
                      <option value="">Select role</option>
                      {STAFF_ROLE_OPTIONS.filter((value) => !data.roles.includes(value)).map(
                        (value) => (
                          <option key={value} value={value}>
                            {ROLE_LABELS[value] ?? value}
                          </option>
                        ),
                      )}
                    </select>
                  </div>
                  <Button
                    onClick={() => addRole.mutate(addRoleDraft)}
                    loading={addRole.isPending}
                    disabled={!addRoleDraft}
                  >
                    Add role
                  </Button>
                </div>

                <p className="text-xs text-muted-foreground">
                  Menus and API access follow every role on the account. The primary role
                  decides the home dashboard. Changes take effect on the next sign-in.
                </p>
                {updateRole.error || addRole.error || removeRole.error ? (
                  <p role="alert" className="text-sm text-destructive">
                    {[updateRole.error, addRole.error, removeRole.error]
                      .filter((error): error is Error => error instanceof Error)
                      .map((error) => error.message)
                      .join(' · ') || 'Could not update the roles'}
                  </p>
                ) : null}
              </CardContent>
            </Card>
          ) : null}
        </>
      ) : null}

      {tab === 'Teaching' ? (
        <Card>
          <CardHeader>
            <CardTitle>Class and subject assignments</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {canAssign ? (
            <form
              className="flex flex-wrap items-end gap-2 rounded-md border border-border p-3"
              onSubmit={(event) => {
                event.preventDefault();
                addAssignment.mutate();
              }}
            >
              <div className="flex flex-col gap-1">
                <label className="text-xs text-muted-foreground" htmlFor="assign-class">
                  Class
                </label>
                <select
                  id="assign-class"
                  className="h-11 min-w-32 rounded-md border border-border bg-card px-3 text-sm"
                  value={assignClassId}
                  onChange={(event) => setAssignClassId(event.target.value)}
                  required
                >
                  <option value="">Select class</option>
                  {(classes.data ?? []).map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.levelName} {row.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs text-muted-foreground" htmlFor="assign-subject">
                  Subject
                </label>
                <select
                  id="assign-subject"
                  className="h-11 min-w-36 rounded-md border border-border bg-card px-3 text-sm"
                  value={assignSubjectId}
                  onChange={(event) => setAssignSubjectId(event.target.value)}
                  required
                >
                  <option value="">Select subject</option>
                  {(subjects.data ?? []).map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs text-muted-foreground" htmlFor="assign-term">
                  Term
                </label>
                <select
                  id="assign-term"
                  className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                  value={effectiveTermId}
                  onChange={(event) => setAssignTermId(event.target.value)}
                >
                  {(terms.data ?? []).map((term) => (
                    <option key={term.id} value={term.id}>
                      {term.name.charAt(0).toUpperCase() + term.name.slice(1)}
                      {term.isCurrent ? ' (current)' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <Button
                type="submit"
                loading={addAssignment.isPending}
                disabled={!assignClassId || !assignSubjectId || !effectiveTermId}
              >
                Assign
              </Button>
              {addAssignment.error ? (
                <p role="alert" className="text-sm text-destructive">
                  {addAssignment.error instanceof Error
                    ? addAssignment.error.message
                    : 'Could not assign'}
                </p>
              ) : null}
            </form>
            ) : null}

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Term</TableHead>
                  <TableHead>Class</TableHead>
                  <TableHead>Subject</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assignments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground">
                      No teaching assignments.
                    </TableCell>
                  </TableRow>
                ) : (
                  assignments.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="capitalize">
                        {row.termName}
                        {row.termIsCurrent ? (
                          <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                            current
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        {row.levelName} {row.className}
                      </TableCell>
                      <TableCell>{row.subjectName}</TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            'rounded-full px-2 py-0.5 text-xs capitalize',
                            row.status === 'approved'
                              ? 'bg-primary/10 text-primary'
                              : row.status === 'rejected'
                                ? 'bg-destructive/10 text-destructive'
                                : 'bg-muted text-muted-foreground',
                          )}
                        >
                          {row.status}
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        {canApprove && row.status === 'pending' ? (
                          <>
                            <Button
                              variant="ghost"
                              onClick={() =>
                                decideAssignment.mutate({
                                  assignmentId: row.id,
                                  status: 'approved',
                                })
                              }
                            >
                              Approve
                            </Button>
                            <Button
                              variant="ghost"
                              onClick={() =>
                                decideAssignment.mutate({
                                  assignmentId: row.id,
                                  status: 'rejected',
                                })
                              }
                            >
                              Reject
                            </Button>
                          </>
                        ) : null}
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${row.subjectName} from ${row.levelName} ${row.className}`}
                          onClick={() => removeAssignment.mutate(row.id)}
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}

      {tab === 'Activity' ? (
        <Card>
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
          </CardHeader>
          <CardContent>
            {activity.length === 0 ? (
              <p className="text-sm text-muted-foreground">No activity logged yet.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border text-sm">
                {activity.map((row) => (
                  <li key={row.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="capitalize">
                      {row.action.replaceAll('_', ' ')}
                      {row.entity ? ` · ${row.entity}` : ''}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {new Date(row.createdAt).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

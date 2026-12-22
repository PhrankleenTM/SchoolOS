import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
import { hasAnyRole, useSession } from '../../lib/session';

type LeaveRow = {
  id: string;
  userId: string;
  staffName: string;
  type: string;
  startDate: string;
  endDate: string;
  reason: string | null;
  status: string;
  decisionNote: string | null;
  decidedAt: string | null;
  createdAt: string;
};

const day = (value?: string | null) =>
  value ? new Date(`${value}T00:00:00`).toLocaleDateString('en-NG', { dateStyle: 'medium' }) : '-';

const days = (start: string, end: string) =>
  Math.max(
    1,
    Math.round((new Date(end).getTime() - new Date(start).getTime()) / 86_400_000) + 1,
  );

const TYPES = ['annual', 'sick', 'maternity', 'paternity', 'emergency', 'other'] as const;

export function LeavePage() {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const isApprover = hasAnyRole(session?.user, [
    'super_admin',
    'school_admin',
    'principal',
    'vice_principal',
  ]);
  const [status, setStatus] = useState('');
  const [form, setForm] = useState({
    type: 'annual',
    startDate: '',
    endDate: '',
    reason: '',
  });

  const leave = useQuery({
    queryKey: ['staff-leave', status],
    queryFn: () => apiFetch<LeaveRow[]>(`/api/hr/leave${status ? `?status=${status}` : ''}`),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['staff-leave'] });

  const apply = useMutation({
    mutationFn: () =>
      apiFetch('/api/hr/leave', {
        method: 'POST',
        body: JSON.stringify({
          type: form.type,
          startDate: form.startDate,
          endDate: form.endDate || form.startDate,
          ...(form.reason ? { reason: form.reason } : {}),
        }),
      }),
    onSuccess: () => {
      setForm({ type: 'annual', startDate: '', endDate: '', reason: '' });
      refresh();
    },
  });

  const decide = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'approved' | 'rejected' }) =>
      apiFetch(`/api/hr/leave/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: decision }),
      }),
    onSuccess: refresh,
  });

  const cancel = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/hr/leave/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Staff leave</h1>
        <p className="text-muted-foreground">
          Apply for leave{isApprover ? ' or review requests from staff' : ''}.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Apply for leave</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-3 sm:grid-cols-4"
            onSubmit={(event) => {
              event.preventDefault();
              apply.mutate();
            }}
          >
            <select
              aria-label="Leave type"
              className="h-11 rounded-md border border-border bg-card px-3 text-sm capitalize"
              value={form.type}
              onChange={(event) => setForm({ ...form, type: event.target.value })}
            >
              {TYPES.map((type) => (
                <option key={type} value={type} className="capitalize">
                  {type}
                </option>
              ))}
            </select>
            <Input
              aria-label="Leave start date"
              type="date"
              value={form.startDate}
              onChange={(event) =>
                setForm({ ...form, startDate: event.target.value, endDate: form.endDate || event.target.value })
              }
              required
            />
            <Input
              aria-label="Leave end date"
              type="date"
              min={form.startDate}
              value={form.endDate}
              onChange={(event) => setForm({ ...form, endDate: event.target.value })}
              required
            />
            <Input
              aria-label="Leave reason"
              placeholder="Reason (optional)"
              value={form.reason}
              onChange={(event) => setForm({ ...form, reason: event.target.value })}
            />
            <div className="sm:col-span-4">
              <Button type="submit" loading={apply.isPending} disabled={!form.startDate}>
                Submit request
              </Button>
              {apply.error ? (
                <p role="alert" className="mt-2 text-sm text-destructive">
                  {apply.error instanceof ApiError ? apply.error.message : 'Could not apply'}
                </p>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between gap-3">
          <CardTitle>{isApprover ? 'Requests' : 'My requests'}</CardTitle>
          <select
            aria-label="Filter by status"
            className="h-11 rounded-md border border-border bg-card px-3 text-sm"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">All statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                {isApprover ? <TableHead>Staff</TableHead> : null}
                <TableHead>Type</TableHead>
                <TableHead>Dates</TableHead>
                <TableHead>Days</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(leave.data ?? []).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={isApprover ? 6 : 5} className="text-muted-foreground">
                    No leave requests yet.
                  </TableCell>
                </TableRow>
              ) : (
                (leave.data ?? []).map((row) => (
                  <TableRow key={row.id}>
                    {isApprover ? <TableCell>{row.staffName}</TableCell> : null}
                    <TableCell className="capitalize">{row.type}</TableCell>
                    <TableCell className="text-xs">
                      {day(row.startDate)} to {day(row.endDate)}
                    </TableCell>
                    <TableCell>{days(row.startDate, row.endDate)}</TableCell>
                    <TableCell>
                      <span
                        className={
                          row.status === 'approved'
                            ? 'rounded-full bg-primary/10 px-2 py-1 text-xs font-medium text-primary'
                            : row.status === 'rejected'
                              ? 'rounded-full bg-destructive/10 px-2 py-1 text-xs font-medium text-destructive'
                              : 'rounded-full bg-muted px-2 py-1 text-xs font-medium text-muted-foreground'
                        }
                      >
                        {row.status}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      {isApprover && row.status === 'pending' ? (
                        <span className="inline-flex gap-1">
                          <Button
                            variant="ghost"
                            onClick={() => decide.mutate({ id: row.id, decision: 'approved' })}
                          >
                            Approve
                          </Button>
                          <Button
                            variant="ghost"
                            onClick={() => decide.mutate({ id: row.id, decision: 'rejected' })}
                          >
                            Reject
                          </Button>
                        </span>
                      ) : row.userId === session?.user.id && row.status === 'pending' ? (
                        <Button variant="ghost" onClick={() => cancel.mutate(row.id)}>
                          Cancel
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          {row.decisionNote ?? '-'}
                        </span>
                      )}
                    </TableCell>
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

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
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

type StaffOption = { id: string; userId: string; name: string; role: string };
type AppraisalRow = {
  id: string;
  userId: string;
  staffName: string;
  period: string;
  rating: number;
  strengths: string | null;
  improvements: string | null;
  goals: string | null;
  status: string;
  reviewedAt: string | null;
};

const currentPeriod = () => new Date().toISOString().slice(0, 7);

export function AppraisalsPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    userId: '',
    period: currentPeriod(),
    rating: '3',
    strengths: '',
    improvements: '',
    goals: '',
  });

  const staff = useQuery({
    queryKey: ['staff-options'],
    queryFn: () =>
      apiFetch<{ rows: StaffOption[] }>('/api/staff?pageSize=50').then((data) => data.rows),
  });
  const appraisals = useQuery({
    queryKey: ['staff-appraisals'],
    queryFn: () => apiFetch<AppraisalRow[]>('/api/hr/appraisals'),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['staff-appraisals'] });

  const add = useMutation({
    mutationFn: () =>
      apiFetch('/api/hr/appraisals', {
        method: 'POST',
        body: JSON.stringify({
          userId: form.userId,
          period: form.period,
          rating: Number(form.rating),
          ...(form.strengths ? { strengths: form.strengths } : {}),
          ...(form.improvements ? { improvements: form.improvements } : {}),
          ...(form.goals ? { goals: form.goals } : {}),
        }),
      }),
    onSuccess: () => {
      setForm({ ...form, strengths: '', improvements: '', goals: '' });
      refresh();
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/hr/appraisals/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Appraisals</h1>
        <p className="text-muted-foreground">
          Record staff performance reviews by period.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>New appraisal</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-3 sm:grid-cols-3"
            onSubmit={(event) => {
              event.preventDefault();
              add.mutate();
            }}
          >
            <select
              aria-label="Appraisal staff"
              className="h-11 rounded-md border border-border bg-card px-3 text-sm"
              value={form.userId}
              onChange={(event) => setForm({ ...form, userId: event.target.value })}
              required
            >
              <option value="">Staff member</option>
              {(staff.data ?? []).map((row) => (
                <option key={row.id} value={row.userId}>
                  {row.name}
                </option>
              ))}
            </select>
            <Input
              aria-label="Appraisal period"
              placeholder="Period, e.g. 2026-12"
              value={form.period}
              onChange={(event) => setForm({ ...form, period: event.target.value })}
            />
            <select
              aria-label="Appraisal rating"
              className="h-11 rounded-md border border-border bg-card px-3 text-sm"
              value={form.rating}
              onChange={(event) => setForm({ ...form, rating: event.target.value })}
            >
              {[1, 2, 3, 4, 5].map((rating) => (
                <option key={rating} value={rating}>
                  {rating} of 5
                </option>
              ))}
            </select>
            <Input
              aria-label="Strengths"
              placeholder="Strengths"
              value={form.strengths}
              onChange={(event) => setForm({ ...form, strengths: event.target.value })}
            />
            <Input
              aria-label="Improvements"
              placeholder="Areas to improve"
              value={form.improvements}
              onChange={(event) => setForm({ ...form, improvements: event.target.value })}
            />
            <Input
              aria-label="Goals"
              placeholder="Goals for next period"
              value={form.goals}
              onChange={(event) => setForm({ ...form, goals: event.target.value })}
            />
            <div className="sm:col-span-3">
              <Button type="submit" loading={add.isPending} disabled={!form.userId}>
                <Plus className="size-4" aria-hidden="true" />
                Add appraisal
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

      <Card>
        <CardHeader>
          <CardTitle>Reviews</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Staff</TableHead>
                <TableHead>Period</TableHead>
                <TableHead>Rating</TableHead>
                <TableHead>Notes</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {(appraisals.data ?? []).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-muted-foreground">
                    No appraisals recorded.
                  </TableCell>
                </TableRow>
              ) : (
                (appraisals.data ?? []).map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{row.staffName}</TableCell>
                    <TableCell>{row.period}</TableCell>
                    <TableCell className="whitespace-nowrap text-accent">
                      {'★'.repeat(row.rating)}
                      <span className="text-muted-foreground">
                        {'☆'.repeat(5 - row.rating)}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {[row.strengths, row.improvements, row.goals].filter(Boolean).join(' · ') ||
                        '-'}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete appraisal for ${row.staffName}`}
                        onClick={() => remove.mutate(row.id)}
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
    </div>
  );
}

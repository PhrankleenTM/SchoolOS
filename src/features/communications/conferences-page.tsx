import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { ApiError, apiFetch } from '../../lib/api';

type SlotRow = {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  location: string | null;
  capacity: number;
  notes: string | null;
  teacherId: string | null;
  teacherName: string | null;
  booked: number;
};

type BookingRow = {
  id: string;
  studentName: string;
  regNumber: string | null;
  status: string;
  note: string | null;
  bookedAt: string;
};

const day = (value?: string | null) =>
  value ? new Date(`${value}T00:00:00`).toLocaleDateString('en-NG', { dateStyle: 'medium' }) : '-';

export function ConferencesPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    date: '',
    startTime: '09:00',
    endTime: '09:15',
    location: '',
    capacity: '1',
    notes: '',
  });
  const [openId, setOpenId] = useState<string | null>(null);

  const slots = useQuery({
    queryKey: ['conference-slots'],
    queryFn: () => apiFetch<SlotRow[]>('/api/conferences/slots'),
  });
  const bookings = useQuery({
    queryKey: ['conference-bookings', openId],
    queryFn: () => apiFetch<BookingRow[]>(`/api/conferences/slots/${openId}/bookings`),
    enabled: Boolean(openId),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['conference-slots'] });

  const create = useMutation({
    mutationFn: () =>
      apiFetch('/api/conferences/slots', {
        method: 'POST',
        body: JSON.stringify({
          date: form.date,
          startTime: form.startTime,
          endTime: form.endTime,
          capacity: Number(form.capacity) || 1,
          ...(form.location ? { location: form.location } : {}),
          ...(form.notes ? { notes: form.notes } : {}),
        }),
      }),
    onSuccess: () => {
      setForm({ ...form, notes: '' });
      refresh();
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/conferences/slots/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setOpenId(null);
      refresh();
    },
  });

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Parent-teacher conferences</h1>
        <p className="text-muted-foreground">
          Publish time slots and see which families booked them.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>New slot</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-3 sm:grid-cols-3"
            onSubmit={(event) => {
              event.preventDefault();
              create.mutate();
            }}
          >
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium" htmlFor="slot-date">
                Date
              </label>
              <Input
                id="slot-date"
                type="date"
                value={form.date}
                onChange={(event) => setForm({ ...form, date: event.target.value })}
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium" htmlFor="slot-start">
                Start
              </label>
              <Input
                id="slot-start"
                type="time"
                value={form.startTime}
                onChange={(event) => setForm({ ...form, startTime: event.target.value })}
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium" htmlFor="slot-end">
                End
              </label>
              <Input
                id="slot-end"
                type="time"
                value={form.endTime}
                onChange={(event) => setForm({ ...form, endTime: event.target.value })}
                required
              />
            </div>
            <Input
              aria-label="Location"
              placeholder="Location (optional)"
              value={form.location}
              onChange={(event) => setForm({ ...form, location: event.target.value })}
            />
            <Input
              aria-label="Capacity"
              type="number"
              min={1}
              max={50}
              placeholder="Capacity"
              value={form.capacity}
              onChange={(event) => setForm({ ...form, capacity: event.target.value })}
            />
            <Input
              aria-label="Slot notes"
              placeholder="Notes (optional)"
              value={form.notes}
              onChange={(event) => setForm({ ...form, notes: event.target.value })}
            />
            <div className="sm:col-span-3">
              <Button type="submit" loading={create.isPending} disabled={!form.date}>
                <Plus className="size-4" aria-hidden="true" />
                Publish slot
              </Button>
              {create.error ? (
                <p role="alert" className="mt-2 text-sm text-destructive">
                  {create.error instanceof ApiError ? create.error.message : 'Could not create'}
                </p>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Upcoming slots</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {(slots.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">No slots published yet.</p>
          ) : (
            (slots.data ?? []).map((slot) => (
              <div key={slot.id} className="rounded-md border border-border p-3 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">
                      {day(slot.date)} · {slot.startTime}-{slot.endTime}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {slot.teacherName ?? 'No teacher'} · {slot.booked}/{slot.capacity} booked
                      {slot.location ? ` · ${slot.location}` : ''}
                      {slot.notes ? ` · ${slot.notes}` : ''}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      onClick={() => setOpenId(openId === slot.id ? null : slot.id)}
                    >
                      Bookings
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Delete slot"
                      onClick={() => remove.mutate(slot.id)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>

                {openId === slot.id ? (
                  <div className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">
                    {bookings.isLoading ? (
                      <p>Loading bookings...</p>
                    ) : (bookings.data ?? []).length === 0 ? (
                      <p>No bookings yet.</p>
                    ) : (
                      <ul className="flex flex-col gap-1">
                        {(bookings.data ?? []).map((booking) => (
                          <li key={booking.id}>
                            {booking.studentName} ({booking.regNumber ?? '-'}) ·{' '}
                            {booking.status}
                            {booking.note ? ` · ${booking.note}` : ''}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : null}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

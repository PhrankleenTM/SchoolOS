import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { PortalBack } from '../../components/portal-back';
import { apiFetch } from '../../lib/api';
import { usePortalContext } from '../../lib/portal';

type SlotRow = {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  location: string | null;
  capacity: number;
  teacherName: string | null;
  booked: number;
  myBookingId: string | null;
  remaining: number;
};

type Response = { child: { name: string }; slots: SlotRow[] };

const day = (value: string) =>
  new Date(`${value}T00:00:00`).toLocaleDateString('en-NG', { dateStyle: 'medium' });

export function PortalConferencesPage() {
  const { studentId, activeChild } = usePortalContext();
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState<Record<string, string>>({});

  const { data, isLoading, error } = useQuery({
    queryKey: ['my-conferences', studentId],
    queryFn: () =>
      apiFetch<Response>(`/api/conferences/me${studentId ? `?studentId=${studentId}` : ''}`),
    enabled: Boolean(studentId),
  });

  const book = useMutation({
    mutationFn: ({ slotId }: { slotId: string }) =>
      apiFetch(`/api/conferences/slots/${slotId}/book`, {
        method: 'POST',
        body: JSON.stringify(notes[slotId] ? { note: notes[slotId] } : {}),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['my-conferences'] }),
  });

  const cancel = useMutation({
    mutationFn: (bookingId: string) =>
      apiFetch(`/api/conferences/bookings/${bookingId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['my-conferences'] }),
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading...</p>;
  if (error || !data) {
    return (
      <div className="flex flex-col gap-4">
        <PortalBack />
        <h1 className="font-heading text-xl font-semibold">Conferences</h1>
        <p className="text-sm text-muted-foreground">
          Conference slots are not available for this account.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <PortalBack />
      <h1 className="font-heading text-xl font-semibold">
        {activeChild?.isSelf
          ? 'Parent-teacher conferences'
          : `${activeChild?.name ?? 'Student'} -- conferences`}
      </h1>

      {data.slots.length === 0 ? (
        <p className="text-sm text-muted-foreground">No conference slots have been published.</p>
      ) : (
        data.slots.map((slot) => (
          <Card key={slot.id}>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                {day(slot.date)} · {slot.startTime}-{slot.endTime}
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              <p className="text-xs text-muted-foreground">
                {slot.teacherName ?? 'Teacher'}
                {slot.location ? ` · ${slot.location}` : ''} · {slot.remaining} of{' '}
                {slot.capacity} place{slot.capacity === 1 ? '' : 's'} left
              </p>

              {slot.myBookingId ? (
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-primary/10 px-2 py-1 text-xs font-medium text-primary">
                    Booked
                  </span>
                  <Button
                    variant="secondary"
                    onClick={() => cancel.mutate(slot.myBookingId!)}
                    loading={cancel.isPending}
                  >
                    Cancel booking
                  </Button>
                </div>
              ) : (
                <>
                  <Input
                    aria-label={`Note for ${slot.date} ${slot.startTime}`}
                    placeholder="What would you like to discuss? (optional)"
                    value={notes[slot.id] ?? ''}
                    onChange={(event) =>
                      setNotes({ ...notes, [slot.id]: event.target.value })
                    }
                  />
                  <div>
                    <Button
                      onClick={() => book.mutate({ slotId: slot.id })}
                      loading={book.isPending}
                      disabled={slot.remaining === 0}
                    >
                      {slot.remaining === 0 ? 'Slot full' : 'Book this slot'}
                    </Button>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        ))
      )}
      {book.error ? (
        <p role="alert" className="text-sm text-destructive">
          Could not book that slot
        </p>
      ) : null}
    </div>
  );
}

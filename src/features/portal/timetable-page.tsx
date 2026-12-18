import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { PortalBack } from '../../components/portal-back';
import { apiFetch } from '../../lib/api';
import { usePortalContext } from '../../lib/portal';

type Slot = {
  id: string;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  subjectName: string;
  teacherName: string | null;
};

type Response = { term: { id: string; name: string } | null; slots: Slot[] };

const DAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];

export function PortalTimetablePage() {
  const { studentId, activeChild } = usePortalContext();
  const { data, isLoading } = useQuery({
    queryKey: ['my-timetable', studentId],
    queryFn: () =>
      apiFetch<Response>(
        `/api/timetable/me${studentId ? `?studentId=${studentId}` : ''}`,
      ),
    enabled: Boolean(studentId),
  });

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Loading...</p>;
  }

  const slots = data?.slots ?? [];

  return (
    <div className="flex flex-col gap-4">
      <PortalBack />
      <div>
        <h1 className="font-heading text-xl font-semibold">
          {activeChild?.isSelf
            ? 'My timetable'
            : `${activeChild?.name ?? 'Student'} — timetable`}
        </h1>
        {data?.term ? (
          <p className="text-sm capitalize text-muted-foreground">{data.term.name} term</p>
        ) : null}
      </div>

      {slots.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            No timetable has been set for this class yet.
          </CardContent>
        </Card>
      ) : (
        DAYS.map((day) => {
          const daySlots = slots.filter((slot) => slot.dayOfWeek === day);
          if (daySlots.length === 0) return null;
          return (
            <Card key={day}>
              <CardHeader className="pb-2">
                <CardTitle className="text-base capitalize">{day}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col divide-y divide-border">
                {daySlots.map((slot) => (
                  <div
                    key={slot.id}
                    className="flex items-center justify-between gap-2 py-2 text-sm"
                  >
                    <span className="font-mono text-xs text-muted-foreground">
                      {slot.startTime}–{slot.endTime}
                    </span>
                    <span className="flex-1 font-medium">{slot.subjectName}</span>
                    <span className="text-xs text-muted-foreground">
                      {slot.teacherName ?? ''}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          );
        })
      )}
    </div>
  );
}

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { PortalBack } from '../../components/portal-back';
import { apiFetch } from '../../lib/api';
import { cn } from '../../lib/cn';
import { usePortalContext } from '../../lib/portal';

type MyAttendance = {
  counts: Record<string, number>;
  total: number;
  rate: number | null;
  recent: { date: string; status: string; note: string | null }[];
};

const statusStyles: Record<string, string> = {
  present: 'bg-primary/10 text-primary',
  absent: 'bg-destructive/10 text-destructive',
  late: 'bg-accent/10 text-accent',
  excused: 'bg-secondary/10 text-secondary',
};

export function PortalAttendancePage() {
  const { studentId, activeChild } = usePortalContext();
  const { data, isLoading, error } = useQuery({
    queryKey: ['my-attendance', studentId],
    queryFn: () =>
      apiFetch<MyAttendance>(
        `/api/attendance/me${studentId ? `?studentId=${studentId}` : ''}`,
      ),
    enabled: Boolean(studentId),
  });

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Loading...</p>;
  }
  if (error) {
    return (
      <p className="text-sm text-muted-foreground">
        Attendance is not available for this account.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <PortalBack />
      <h1 className="font-heading text-xl font-semibold">
        {activeChild?.isSelf
          ? 'My attendance'
          : `${activeChild?.name ?? 'Student'} — attendance`}
      </h1>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Attendance rate</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-heading text-2xl font-semibold">
              {data?.rate === null ? 'No data' : `${data?.rate}%`}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Days recorded</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-heading text-2xl font-semibold">{data?.total ?? 0}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent days</CardTitle>
        </CardHeader>
        <CardContent>
          {(data?.recent ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">No attendance recorded yet.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {data?.recent.map((row, index) => (
                <li
                  key={`${row.date}-${index}`}
                  className="flex min-h-11 items-center justify-between gap-2 py-2"
                >
                  <span className="text-sm">{row.date}</span>
                  <span
                    className={cn(
                      'rounded-full px-2 py-1 text-xs font-medium capitalize',
                      statusStyles[row.status],
                    )}
                  >
                    {row.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

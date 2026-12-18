import { useQuery } from '@tanstack/react-query';
import { BedDouble, BookOpen, Bus } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { PortalBack } from '../../components/portal-back';
import { apiFetch } from '../../lib/api';
import { usePortalContext } from '../../lib/portal';

type Response = {
  transport: {
    routeName: string;
    driverName: string | null;
    driverPhone: string | null;
    fareKobo: number;
    stopName: string | null;
  } | null;
  hostel: { hostelName: string; roomName: string; bedNumber: string | null } | null;
  loans: { id: string; bookTitle: string; borrowedAt: string; dueAt: string }[];
};

const naira = (kobo: number) =>
  `₦${(kobo / 100).toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;

const day = (value: string) =>
  new Date(value).toLocaleDateString('en-NG', { dateStyle: 'medium' });

export function PortalServicesPage() {
  const { studentId, activeChild } = usePortalContext();
  const { data, isLoading } = useQuery({
    queryKey: ['my-services', studentId],
    queryFn: () =>
      apiFetch<Response>(
        `/api/operations/me${studentId ? `?studentId=${studentId}` : ''}`,
      ),
    enabled: Boolean(studentId),
  });

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Loading...</p>;
  }

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="flex flex-col gap-4">
      <PortalBack />
      <h1 className="font-heading text-xl font-semibold">
        {activeChild?.isSelf
          ? 'My school services'
          : `${activeChild?.name ?? 'Student'} — school services`}
      </h1>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Bus className="size-4" aria-hidden="true" />
            Transport
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          {data?.transport ? (
            <div className="flex flex-col gap-1">
              <p className="font-medium">{data.transport.routeName}</p>
              <p className="text-muted-foreground">
                {data.transport.stopName ? `${data.transport.stopName} · ` : ''}
                Fare {naira(data.transport.fareKobo)}
              </p>
              {data.transport.driverName ? (
                <p className="text-xs text-muted-foreground">
                  Driver {data.transport.driverName}
                  {data.transport.driverPhone ? ` · ${data.transport.driverPhone}` : ''}
                </p>
              ) : null}
            </div>
          ) : (
            <p className="text-muted-foreground">Not on a school bus.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <BedDouble className="size-4" aria-hidden="true" />
            Hostel
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          {data?.hostel ? (
            <p>
              <span className="font-medium">{data.hostel.hostelName}</span> ·{' '}
              {data.hostel.roomName}
              {data.hostel.bedNumber ? ` · bed ${data.hostel.bedNumber}` : ''}
            </p>
          ) : (
            <p className="text-muted-foreground">Day student.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <BookOpen className="size-4" aria-hidden="true" />
            Library
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          {(data?.loans ?? []).length === 0 ? (
            <p className="text-muted-foreground">No books out.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {data?.loans.map((loan) => (
                <li key={loan.id} className="flex items-center justify-between gap-2 py-2">
                  <span className="font-medium">{loan.bookTitle}</span>
                  <span
                    className={
                      loan.dueAt < today ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'
                    }
                  >
                    due {day(loan.dueAt)}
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

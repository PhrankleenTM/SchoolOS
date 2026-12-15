import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { apiFetch } from '../../lib/api';
import { usePortalContext } from '../../lib/portal';

type MyFees = {
  invoices: {
    id: string;
    invoiceNumber: string;
    totalKobo: number;
    paidKobo: number;
    balanceKobo: number;
    status: string;
  }[];
  summary: { expected: number; paid: number; balance: number };
};

const naira = (kobo: number) =>
  `₦${(kobo / 100).toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;

export function PortalFeesPage() {
  const { studentId, activeChild } = usePortalContext();
  const { data, isLoading } = useQuery({
    queryKey: ['my-fees', studentId],
    queryFn: () =>
      apiFetch<MyFees>(`/api/fees/me${studentId ? `?studentId=${studentId}` : ''}`),
    enabled: Boolean(studentId),
  });

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Loading...</p>;
  }

  const summary = data?.summary ?? { expected: 0, paid: 0, balance: 0 };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-heading text-xl font-semibold">
        {activeChild?.isSelf ? 'My fees' : `${activeChild?.name ?? 'Student'} — fees`}
      </h1>

      <div className="grid grid-cols-3 gap-3">
        {[
          { label: 'Billed', value: summary.expected },
          { label: 'Paid', value: summary.paid },
          { label: 'Balance', value: summary.balance },
        ].map((card) => (
          <Card key={card.label}>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs text-muted-foreground">{card.label}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="font-heading text-lg font-semibold">{naira(card.value)}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {(data?.invoices ?? []).length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            No invoices yet.
          </CardContent>
        </Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {data?.invoices.map((invoice) => (
            <li key={invoice.id}>
              <Card>
                <CardContent className="flex items-center justify-between gap-3 pt-6">
                  <div>
                    <p className="font-medium">{invoice.invoiceNumber}</p>
                    <p className="text-xs text-muted-foreground">
                      {naira(invoice.paidKobo)} paid of {naira(invoice.totalKobo)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-medium">{naira(invoice.balanceKobo)}</p>
                    <p className="text-xs capitalize text-muted-foreground">{invoice.status}</p>
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

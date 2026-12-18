import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { PortalBack } from '../../components/portal-back';
import { ApiError, apiFetch } from '../../lib/api';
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
  const [payError, setPayError] = useState<string | null>(null);
  const { data, isLoading } = useQuery({
    queryKey: ['my-fees', studentId],
    queryFn: () =>
      apiFetch<MyFees>(`/api/fees/me${studentId ? `?studentId=${studentId}` : ''}`),
    enabled: Boolean(studentId),
  });

  const pay = useMutation({
    mutationFn: (invoiceId: string) =>
      apiFetch<{ checkoutUrl: string; provider: string }>(
        `/api/fees/invoices/${invoiceId}/pay`,
        { method: 'POST' },
      ),
    onMutate: () => setPayError(null),
    onSuccess: (result) => {
      window.location.href = result.checkoutUrl;
    },
    onError: (cause) =>
      setPayError(cause instanceof ApiError ? cause.message : 'Could not start the payment'),
  });

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Loading...</p>;
  }

  const summary = data?.summary ?? { expected: 0, paid: 0, balance: 0 };

  return (
    <div className="flex flex-col gap-4">
      <PortalBack />
      <h1 className="font-heading text-xl font-semibold">
        {activeChild?.isSelf ? 'My fees' : `${activeChild?.name ?? 'Student'} — fees`}
      </h1>

      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-3">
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
              <p className="break-words font-heading text-base font-semibold sm:text-lg">
                {naira(card.value)}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {payError ? (
        <p role="alert" className="text-sm text-destructive">
          {payError}
        </p>
      ) : null}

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
                <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6">
                  <div>
                    <p className="font-medium">{invoice.invoiceNumber}</p>
                    <p className="text-xs text-muted-foreground">
                      {naira(invoice.paidKobo)} paid of {naira(invoice.totalKobo)}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <p className="font-medium">{naira(invoice.balanceKobo)}</p>
                    <p className="text-xs capitalize text-muted-foreground">{invoice.status}</p>
                    {invoice.balanceKobo > 0 ? (
                      <Button
                        variant="secondary"
                        onClick={() => pay.mutate(invoice.id)}
                        disabled={pay.isPending}
                      >
                        {pay.isPending ? 'Starting...' : 'Pay online'}
                      </Button>
                    ) : null}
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

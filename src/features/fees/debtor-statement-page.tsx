import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/button';
import { SchoolCrest } from '../../components/brand';
import { apiFetch } from '../../lib/api';

type Statement = {
  student: {
    id: string;
    name: string;
    regNumber: string | null;
    email: string | null;
    phone: string | null;
    status: string;
    classId: string | null;
    className: string | null;
    levelName: string | null;
    admissionDate: string | null;
  };
  school: {
    name?: string;
    logoUrl?: string | null;
    motto?: string | null;
    address?: string | null;
    phone?: string | null;
    email?: string | null;
  };
  term: {
    id: string;
    name: string;
    startDate: string | null;
    endDate: string | null;
  } | null;
  guardians: {
    id: string;
    firstName: string;
    lastName: string;
    phone: string | null;
    email: string | null;
    relationship: string | null;
    isPrimary: boolean;
  }[];
  invoices: {
    id: string;
    invoiceNumber: string;
    totalKobo: number;
    paidKobo: number;
    balanceKobo: number;
    status: string;
    dueDate: string | null;
    createdAt: string;
    items: { id: string; description: string; amountKobo: number }[];
    payments: {
      id: string;
      amountKobo: number;
      method: string | null;
      provider: string | null;
      status: string;
      paidAt: string | null;
      createdAt: string;
      receipt: { receiptNumber: string; issuedAt: string } | null;
    }[];
  }[];
  summary: { expected: number; paid: number; balance: number };
};

const naira = (kobo: number) =>
  `₦${(kobo / 100).toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;

const day = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString('en-NG', { dateStyle: 'medium' }) : '-';

export function DebtorStatementPage() {
  const { studentId } = useParams();
  const [params] = useSearchParams();
  const termId = params.get('termId') ?? '';

  const { data, isLoading, error } = useQuery({
    queryKey: ['debtor-statement', studentId, termId],
    queryFn: () =>
      apiFetch<Statement>(
        `/api/fees/reports/debtors/${studentId}/statement${
          termId ? `?termId=${termId}` : ''
        }`,
      ),
    enabled: Boolean(studentId),
  });

  if (isLoading) {
    return <p className="p-6 text-sm text-muted-foreground">Loading statement...</p>;
  }
  if (error || !data) {
    return (
      <main className="grid min-h-screen place-items-center bg-background px-4">
        <p className="text-sm text-muted-foreground">
          This statement is not available. You may not have access, or the student was
          removed.
        </p>
      </main>
    );
  }

  const { student, school, term, guardians, invoices, summary } = data;

  return (
    <main className="min-h-screen bg-background px-4 py-8 print:bg-white print:p-0">
      <div className="mx-auto mb-4 flex max-w-3xl justify-between print:hidden">
        <Link to="/admin/fees">
          <Button variant="ghost">Back to fees</Button>
        </Link>
        <Button onClick={() => window.print()}>
          <Printer className="size-4" aria-hidden="true" />
          Print
        </Button>
      </div>

      <article className="mx-auto max-w-3xl rounded-lg border border-border bg-card p-6 text-foreground shadow-sm print:max-w-none print:rounded-none print:border-0 print:shadow-none">
        <header className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div className="flex items-start gap-3">
            <SchoolCrest name={school.name} logoUrl={school.logoUrl} className="size-12" />
            <div>
              <h1 className="font-heading text-2xl font-semibold">{school.name ?? 'School'}</h1>
              {school.motto ? (
                <p className="text-sm text-muted-foreground">{school.motto}</p>
              ) : null}
              {school.address ? (
                <p className="text-xs text-muted-foreground">{school.address}</p>
              ) : null}
              <p className="text-xs text-muted-foreground">
                {[school.phone, school.email].filter(Boolean).join(' · ')}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-sm font-medium">Fee Statement</p>
            <p className="text-xs text-muted-foreground">
              {term ? `${term.name.charAt(0).toUpperCase() + term.name.slice(1)} term` : 'All terms'}
            </p>
            <p className="text-xs text-muted-foreground">Printed {day(new Date().toISOString())}</p>
          </div>
        </header>

        <section className="grid gap-2 border-b border-border py-4 text-sm sm:grid-cols-2">
          <p>
            <span className="text-muted-foreground">Student: </span>
            <strong>{student.name}</strong>
          </p>
          <p>
            <span className="text-muted-foreground">Reg number: </span>
            <span className="font-mono">{student.regNumber ?? '-'}</span>
          </p>
          <p>
            <span className="text-muted-foreground">Class: </span>
            {student.levelName && student.className
              ? `${student.levelName} ${student.className}`
              : 'Unassigned'}
          </p>
          <p>
            <span className="text-muted-foreground">Status: </span>
            <span className="capitalize">{student.status}</span>
          </p>
          <p>
            <span className="text-muted-foreground">Guardian: </span>
            {guardians.length > 0
              ? guardians
                  .map(
                    (guardian) =>
                      `${guardian.firstName} ${guardian.lastName}${
                        guardian.relationship ? ` (${guardian.relationship})` : ''
                      }${guardian.phone ? ` · ${guardian.phone}` : ''}`,
                  )
                  .join('; ')
              : '-'}
          </p>
          <p>
            <span className="text-muted-foreground">Term dates: </span>
            {term ? `${term.startDate ?? '-'} to ${term.endDate ?? '-'}` : 'All terms'}
          </p>
        </section>

        {invoices.length === 0 ? (
          <p className="mt-6 text-sm text-muted-foreground">
            No invoice has been raised for this student.
          </p>
        ) : (
          invoices.map((invoice) => (
            <section key={invoice.id} className="mt-5 overflow-hidden rounded-md border border-border">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/60 px-3 py-2">
                <p className="font-mono text-sm font-medium">{invoice.invoiceNumber}</p>
                <p className="text-xs capitalize text-muted-foreground">
                  {invoice.status} · issued {day(invoice.createdAt)}
                  {invoice.dueDate ? ` · due ${invoice.dueDate}` : ''}
                </p>
              </div>

              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground">
                    <th className="p-2 font-medium">Item</th>
                    <th className="p-2 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {invoice.items.map((item) => (
                    <tr key={item.id} className="border-b border-border">
                      <td className="p-2">{item.description}</td>
                      <td className="p-2 text-right font-mono">{naira(item.amountKobo)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="grid gap-2 px-3 py-2 text-sm sm:grid-cols-3">
                <p>
                  <span className="text-muted-foreground">Total: </span>
                  <strong>{naira(invoice.totalKobo)}</strong>
                </p>
                <p>
                  <span className="text-muted-foreground">Paid: </span>
                  {naira(invoice.paidKobo)}
                </p>
                <p>
                  <span className="text-muted-foreground">Balance: </span>
                  <strong>{naira(invoice.balanceKobo)}</strong>
                </p>
              </div>

              {invoice.payments.length > 0 ? (
                <table className="w-full border-t border-border text-sm">
                  <thead>
                    <tr className="text-left text-muted-foreground">
                      <th className="p-2 font-medium">Payment</th>
                      <th className="p-2 font-medium">Method</th>
                      <th className="p-2 font-medium">Receipt</th>
                      <th className="p-2 text-right font-medium">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoice.payments.map((payment) => (
                      <tr key={payment.id} className="border-t border-border">
                        <td className="p-2">{day(payment.paidAt ?? payment.createdAt)}</td>
                        <td className="p-2 capitalize">{payment.method ?? payment.provider ?? '-'}</td>
                        <td className="p-2 font-mono text-xs">
                          {payment.receipt?.receiptNumber ?? '-'}
                        </td>
                        <td className="p-2 text-right font-mono">{naira(payment.amountKobo)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : null}
            </section>
          ))
        )}

        <section className="mt-5 grid gap-2 rounded-md bg-muted p-4 text-sm sm:grid-cols-3">
          <p>
            <span className="text-muted-foreground">Billed: </span>
            <strong>{naira(summary.expected)}</strong>
          </p>
          <p>
            <span className="text-muted-foreground">Paid: </span>
            <strong>{naira(summary.paid)}</strong>
          </p>
          <p>
            <span className="text-muted-foreground">Outstanding: </span>
            <strong className={summary.balance > 0 ? 'text-destructive' : undefined}>
              {naira(summary.balance)}
            </strong>
          </p>
        </section>

        <footer className="mt-8 flex items-end justify-between gap-4 border-t border-border pt-4 text-xs text-muted-foreground">
          <span>This statement reflects payments recorded up to {day(new Date().toISOString())}.</span>
          <span className="border-t border-border pt-1">Bursar's signature</span>
        </footer>
        <img
          src="/brand/print/report-card-footer-mono.svg"
          alt=""
          aria-hidden="true"
          className="mt-6 w-full"
        />
      </article>
    </main>
  );
}

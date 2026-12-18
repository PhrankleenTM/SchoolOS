import { useQuery } from '@tanstack/react-query';
import { Banknote, FileText, Receipt, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table';
import { apiFetch } from '../../lib/api';
import { useSession } from '../../lib/session';

type BursarSummary = {
  currentTerm: { id: string; name: string } | null;
  fees: { expected: number; collected: number; outstanding: number; invoices: number };
  byStatus: { status: string; invoices: number; outstanding: number }[];
  debtors: { studentId: string; name: string; regNumber: string | null; balance: number }[];
  recentPayments: {
    id: string;
    amountKobo: number;
    method: string | null;
    provider: string | null;
    status: string;
    paidAt: string | null;
    createdAt: string;
    studentName: string;
  }[];
};

const naira = (kobo: number) =>
  `₦${(kobo / 100).toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;

export function BursarDashboard() {
  const { data: session } = useSession();
  const summary = useQuery({
    queryKey: ['dashboard-bursar'],
    queryFn: () => apiFetch<BursarSummary>('/api/dashboard/bursar'),
    retry: false,
  });

  const data = summary.data;
  const stats = [
    { label: 'Expected', value: data ? naira(data.fees.expected) : '...', icon: Receipt },
    { label: 'Collected', value: data ? naira(data.fees.collected) : '...', icon: Banknote },
    {
      label: 'Outstanding',
      value: data ? naira(data.fees.outstanding) : '...',
      icon: Banknote,
    },
    { label: 'Invoices', value: data ? String(data.fees.invoices) : '...', icon: Users },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">
          Welcome, {session?.user.name ?? 'Bursar'}
        </h1>
        <p className="text-muted-foreground">
          Fees and collections
          {data?.currentTerm ? ` (${data.currentTerm.name} term)` : ''}.
        </p>
      </div>

      <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.label}>
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {stat.label}
              </CardTitle>
              <stat.icon className="size-5 text-primary" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <p className="font-heading text-2xl font-semibold">{stat.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 text-sm">
        {(data?.byStatus ?? []).map((row) => (
          <span key={row.status} className="rounded-full border border-border px-3 py-1 capitalize">
            {row.status}: <strong>{row.invoices}</strong> · {naira(row.outstanding)}{' '}
            outstanding
          </span>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Top debtors</CardTitle>
            <Link to="/admin/fees" className="text-sm text-primary underline">
              All fees
            </Link>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            {(data?.debtors ?? []).length === 0 ? (
              <p className="text-muted-foreground">No outstanding balances.</p>
            ) : (
              data?.debtors.map((row) => (
                <Link
                  key={row.studentId}
                  to={`/admin/fees/debtors/${row.studentId}/statement${
                    data.currentTerm ? `?termId=${data.currentTerm.id}` : ''
                  }`}
                  className="flex min-h-11 items-center justify-between gap-2 rounded-md border border-border px-3 hover:bg-muted"
                >
                  <span>
                    <span className="font-medium">{row.name}</span>
                    <span className="block font-mono text-xs text-muted-foreground">
                      {row.regNumber ?? 'No reg number'}
                    </span>
                  </span>
                  <span className="flex items-center gap-2 font-medium">
                    {naira(row.balance)}
                    <FileText className="size-4" aria-hidden="true" />
                  </span>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent payments</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Method</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(data?.recentPayments ?? []).length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center text-muted-foreground">
                      No payments recorded yet
                    </TableCell>
                  </TableRow>
                ) : (
                  data?.recentPayments.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell>{row.studentName}</TableCell>
                      <TableCell>{naira(row.amountKobo)}</TableCell>
                      <TableCell className="capitalize">
                        {row.method ?? row.provider ?? '-'}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

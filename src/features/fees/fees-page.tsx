import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, FileText, Plus, Receipt, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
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

type ClassRow = { id: string; name: string; levelName: string; classLevelId: string };
type TermRow = { id: string; name: string; isCurrent: boolean };
type LevelRow = { id: string; name: string };
type Summary = { expected: number; collected: number; outstanding: number; invoices: number };
type InvoiceRow = {
  id: string;
  invoiceNumber: string;
  studentName: string;
  regNumber: string | null;
  totalKobo: number;
  paidKobo: number;
  balanceKobo: number;
  status: string;
};

const naira = (kobo: number) =>
  `₦${(kobo / 100).toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;

function downloadCsv(filename: string, rows: (string | number)[][]) {
  const csv = rows
    .map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function FeesPage() {
  const queryClient = useQueryClient();
  const [classId, setClassId] = useState('');
  const [termId, setTermId] = useState('');
  const [levelId, setLevelId] = useState('');
  const [structureName, setStructureName] = useState('Term fees');
  const [items, setItems] = useState([{ name: 'Tuition', amount: '' }]);
  const [paying, setPaying] = useState<InvoiceRow | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'cash' | 'transfer' | 'pos' | 'other'>('cash');
  const [payReference, setPayReference] = useState('');
  const [receipt, setReceipt] = useState<string | null>(null);

  const classes = useQuery({
    queryKey: ['classes'],
    queryFn: () => apiFetch<ClassRow[]>('/api/academics/classes'),
  });
  const terms = useQuery({
    queryKey: ['terms'],
    queryFn: () => apiFetch<TermRow[]>('/api/academics/terms'),
  });
  const levels = useQuery({
    queryKey: ['class-levels'],
    queryFn: () => apiFetch<LevelRow[]>('/api/academics/class-levels'),
  });

  const effectiveTermId =
    termId || terms.data?.find((term) => term.isCurrent)?.id || terms.data?.[0]?.id || '';

  const invoices = useQuery({
    queryKey: ['fees-invoices', classId, effectiveTermId],
    queryFn: () => {
      const params = new URLSearchParams({ pageSize: '50' });
      if (classId) params.set('classId', classId);
      if (effectiveTermId) params.set('termId', effectiveTermId);
      return apiFetch<{ rows: InvoiceRow[]; total: number }>(
        `/api/fees/invoices?${params.toString()}`,
      );
    },
    enabled: Boolean(effectiveTermId),
  });

  const summary = useQuery({
    queryKey: ['fees-summary', effectiveTermId],
    queryFn: () =>
      apiFetch<Summary>(`/api/fees/summary?termId=${effectiveTermId}`),
    enabled: Boolean(effectiveTermId),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['fees-invoices'] });
    queryClient.invalidateQueries({ queryKey: ['fees-summary'] });
  };

  const createStructure = useMutation({
    mutationFn: () =>
      apiFetch('/api/fees/structures', {
        method: 'POST',
        body: JSON.stringify({
          classLevelId: levelId,
          termId: effectiveTermId,
          name: structureName,
          items: items.map((item) => ({
            name: item.name,
            amountKobo: Math.round(Number(item.amount) * 100),
          })),
        }),
      }),
    onSuccess: () => {
      setItems([{ name: 'Tuition', amount: '' }]);
      queryClient.invalidateQueries({ queryKey: ['fee-structures'] });
    },
  });

  const generate = useMutation({
    mutationFn: () =>
      apiFetch<{ created: number; skipped: number }>('/api/fees/invoices/generate', {
        method: 'POST',
        body: JSON.stringify({ classId, termId: effectiveTermId }),
      }),
    onSuccess: refresh,
  });

  const recordPayment = useMutation({
    mutationFn: () =>
      apiFetch<{ receipt: { receiptNumber: string } }>('/api/fees/payments/manual', {
        method: 'POST',
        body: JSON.stringify({
          invoiceId: paying?.id,
          amountKobo: Math.round(Number(payAmount) * 100),
          method: payMethod,
          ...(payReference ? { reference: payReference } : {}),
        }),
      }),
    onSuccess: (data) => {
      setReceipt(data.receipt.receiptNumber);
      setPaying(null);
      setPayAmount('');
      setPayReference('');
      refresh();
    },
  });

  const error =
    createStructure.error ?? generate.error ?? recordPayment.error ?? undefined;
  const rows = invoices.data?.rows ?? [];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold">Fees</h1>
          <p className="text-muted-foreground">Structures, invoices, payments and receipts.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Term"
            className="h-11 rounded-md border border-border bg-card px-3 text-sm"
            value={effectiveTermId}
            onChange={(event) => setTermId(event.target.value)}
          >
            {(terms.data ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.name.charAt(0).toUpperCase() + row.name.slice(1)}
                {row.isCurrent ? ' (current)' : ''}
              </option>
            ))}
          </select>
          <select
            aria-label="Class"
            className="h-11 rounded-md border border-border bg-card px-3 text-sm"
            value={classId}
            onChange={(event) => setClassId(event.target.value)}
          >
            <option value="">All classes</option>
            {(classes.data ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.levelName} {row.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: 'Expected', value: summary.data?.expected, icon: Banknote },
          { label: 'Collected', value: summary.data?.collected, icon: Receipt },
          { label: 'Outstanding', value: summary.data?.outstanding, icon: Receipt },
        ].map((card) => (
          <Card key={card.label}>
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {card.label}
              </CardTitle>
              <card.icon className="size-5 text-primary" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <p className="font-heading text-2xl font-semibold">
                {card.value === undefined ? '...' : naira(card.value)}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error instanceof ApiError ? error.message : 'Something went wrong'}
        </p>
      ) : null}
      {receipt ? (
        <p role="status" className="rounded-md border border-border bg-muted px-4 py-3 text-sm">
          Payment recorded. Receipt: <strong>{receipt}</strong>
        </p>
      ) : null}

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle>Invoices</CardTitle>
          <Button
            variant="secondary"
            onClick={() => generate.mutate()}
            disabled={!classId || !effectiveTermId || generate.isPending}
          >
            <Plus className="size-4" aria-hidden="true" />
            {generate.isPending ? 'Generating...' : 'Generate for class'}
          </Button>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {generate.data ? (
            <p className="text-sm text-muted-foreground">
              {generate.data.created} invoices created, {generate.data.skipped} already existed.
            </p>
          ) : null}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice</TableHead>
                <TableHead>Student</TableHead>
                <TableHead>Total</TableHead>
                <TableHead>Balance</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    No invoices for this term yet
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-mono text-xs">{row.invoiceNumber}</TableCell>
                    <TableCell>
                      <p className="font-medium">{row.studentName}</p>
                      <p className="font-mono text-xs text-muted-foreground">
                        {row.regNumber ?? 'No reg number'}
                      </p>
                    </TableCell>
                    <TableCell>{naira(row.totalKobo)}</TableCell>
                    <TableCell>{naira(row.balanceKobo)}</TableCell>
                    <TableCell className="capitalize">{row.status}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setPaying(row);
                          setPayAmount(String(row.balanceKobo / 100));
                          setReceipt(null);
                        }}
                      >
                        Record payment
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>

          {paying ? (
            <form
              className="flex flex-wrap items-end gap-2 rounded-md border border-border p-4"
              onSubmit={(event) => {
                event.preventDefault();
                recordPayment.mutate();
              }}
            >
              <p className="w-full text-sm font-medium">
                Payment for {paying.studentName} ({naira(paying.balanceKobo)} outstanding)
              </p>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-muted-foreground" htmlFor="pay-amount">
                  Amount (Naira)
                </label>
                <Input
                  id="pay-amount"
                  type="number"
                  min={1}
                  step="0.01"
                  className="w-40"
                  value={payAmount}
                  onChange={(event) => setPayAmount(event.target.value)}
                  required
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-muted-foreground" htmlFor="pay-method">
                  Method
                </label>
                <select
                  id="pay-method"
                  className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                  value={payMethod}
                  onChange={(event) =>
                    setPayMethod(event.target.value as typeof payMethod)
                  }
                >
                  <option value="cash">Cash</option>
                  <option value="transfer">Transfer</option>
                  <option value="pos">POS</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-muted-foreground" htmlFor="pay-ref">
                  Reference
                </label>
                <Input
                  id="pay-ref"
                  className="w-40"
                  value={payReference}
                  onChange={(event) => setPayReference(event.target.value)}
                />
              </div>
              <Button type="submit" disabled={recordPayment.isPending}>
                {recordPayment.isPending ? 'Saving...' : 'Save payment'}
              </Button>
              <Button variant="ghost" onClick={() => setPaying(null)}>
                Cancel
              </Button>
            </form>
          ) : null}
        </CardContent>
      </Card>

      <FeeReports termId={effectiveTermId} classId={classId} />

      <ExpensesCard />

      <Card>
        <CardHeader>
          <CardTitle>Fee structure</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              createStructure.mutate();
            }}
          >
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Class level"
                className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                value={levelId}
                onChange={(event) => setLevelId(event.target.value)}
                required
              >
                <option value="">Select class level</option>
                {(levels.data ?? []).map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
              </select>
              <Input
                aria-label="Fee structure name"
                className="min-w-40 flex-1"
                value={structureName}
                onChange={(event) => setStructureName(event.target.value)}
                required
              />
            </div>

            {items.map((item, index) => (
              <div key={index} className="flex gap-2">
                <Input
                  aria-label={`Fee item ${index + 1} name`}
                  placeholder="Tuition"
                  value={item.name}
                  onChange={(event) => {
                    const next = [...items];
                    next[index] = { ...item, name: event.target.value };
                    setItems(next);
                  }}
                  required
                />
                <Input
                  aria-label={`Fee item ${index + 1} amount in Naira`}
                  type="number"
                  min={1}
                  step="0.01"
                  placeholder="Amount"
                  className="w-40"
                  value={item.amount}
                  onChange={(event) => {
                    const next = [...items];
                    next[index] = { ...item, amount: event.target.value };
                    setItems(next);
                  }}
                  required
                />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove fee item ${index + 1}`}
                  onClick={() => setItems(items.filter((_, position) => position !== index))}
                  disabled={items.length === 1}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              </div>
            ))}

            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                onClick={() => setItems([...items, { name: '', amount: '' }])}
              >
                <Plus className="size-4" aria-hidden="true" />
                Add item
              </Button>
              <Button type="submit" disabled={createStructure.isPending || !levelId}>
                {createStructure.isPending ? 'Saving...' : 'Save structure'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <ProvidersCard />
    </div>
  );
}

type ProviderRow = {
  key: string;
  displayName: string;
  supportedMethods: string[];
  enabled: boolean;
  isDefault: boolean;
  mode: 'test' | 'live';
};

function ProvidersCard() {
  const queryClient = useQueryClient();
  const providers = useQuery({
    queryKey: ['fee-providers'],
    queryFn: () => apiFetch<ProviderRow[]>('/api/fees/providers'),
  });

  const update = useMutation({
    mutationFn: ({ key, body }: { key: string; body: Record<string, unknown> }) =>
      apiFetch(`/api/fees/providers/${key}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['fee-providers'] }),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Payment providers</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {(providers.data ?? []).map((provider) => (
          <div
            key={provider.key}
            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3"
          >
            <div>
              <p className="font-medium">
                {provider.displayName}
                {provider.isDefault ? ' (default)' : ''}
              </p>
              <p className="text-xs capitalize text-muted-foreground">
                {provider.mode} · {provider.supportedMethods.join(', ')}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                onClick={() =>
                  update.mutate({ key: provider.key, body: { enabled: !provider.enabled } })
                }
              >
                {provider.enabled ? 'Disable' : 'Enable'}
              </Button>
              <Button
                variant="ghost"
                disabled={provider.isDefault}
                onClick={() =>
                  update.mutate({ key: provider.key, body: { isDefault: true, enabled: true } })
                }
              >
                Make default
              </Button>
            </div>
          </div>
        ))}
        {update.error ? (
          <p role="alert" className="text-sm text-destructive">
            {update.error instanceof ApiError ? update.error.message : 'Could not update'}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

type ReportSummary = {
  termId: string | null;
  overall: { expected: number; collected: number; outstanding: number; invoices: number };
  byStatus: {
    status: string;
    expected: number;
    collected: number;
    outstanding: number;
    invoices: number;
  }[];
  byClass: {
    classId: string | null;
    className: string | null;
    levelName: string | null;
    students: number;
    expected: number;
    collected: number;
    outstanding: number;
    invoices: number;
  }[];
};

type DebtorRow = {
  studentId: string;
  name: string;
  regNumber: string | null;
  classId: string | null;
  className: string | null;
  levelName: string | null;
  invoices: number;
  expected: number;
  paid: number;
  balance: number;
  oldestDue: string | null;
};

type Debtors = {
  rows: DebtorRow[];
  totals: { students: number; expected: number; paid: number; balance: number };
};

function FeeReports({ termId, classId }: { termId: string; classId: string }) {
  const summary = useQuery({
    queryKey: ['fee-report-summary', termId],
    queryFn: () => apiFetch<ReportSummary>(`/api/fees/reports/summary?termId=${termId}`),
    enabled: Boolean(termId),
  });
  const debtors = useQuery({
    queryKey: ['fee-report-debtors', termId, classId],
    queryFn: () => {
      const params = new URLSearchParams();
      if (termId) params.set('termId', termId);
      if (classId) params.set('classId', classId);
      return apiFetch<Debtors>(`/api/fees/reports/debtors?${params.toString()}`);
    },
    enabled: Boolean(termId),
  });

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle>Collection report</CardTitle>
          <Button
            variant="secondary"
            onClick={() =>
              downloadCsv('fee-collection.csv', [
                ['Class', 'Students', 'Invoices', 'Expected', 'Collected', 'Outstanding'],
                ...(summary.data?.byClass ?? []).map((row) => [
                  row.levelName && row.className
                    ? `${row.levelName} ${row.className}`
                    : 'Unassigned',
                  row.students,
                  row.invoices,
                  row.expected / 100,
                  row.collected / 100,
                  row.outstanding / 100,
                ]),
              ])
            }
            disabled={(summary.data?.byClass ?? []).length === 0}
          >
            Export CSV
          </Button>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2 text-sm">
            {(summary.data?.byStatus ?? []).map((row) => (
              <span
                key={row.status}
                className="rounded-full border border-border px-3 py-1 capitalize"
              >
                {row.status}: <strong>{row.invoices}</strong> · {naira(row.outstanding)}{' '}
                outstanding
              </span>
            ))}
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Class</TableHead>
                <TableHead>Students</TableHead>
                <TableHead>Expected</TableHead>
                <TableHead>Collected</TableHead>
                <TableHead>Outstanding</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(summary.data?.byClass ?? []).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    No invoices for this term yet
                  </TableCell>
                </TableRow>
              ) : (
                summary.data?.byClass.map((row) => (
                  <TableRow key={row.classId ?? 'unassigned'}>
                    <TableCell className="font-medium">
                      {row.levelName && row.className
                        ? `${row.levelName} ${row.className}`
                        : 'Unassigned'}
                    </TableCell>
                    <TableCell>{row.students}</TableCell>
                    <TableCell>{naira(row.expected)}</TableCell>
                    <TableCell>{naira(row.collected)}</TableCell>
                    <TableCell>{naira(row.outstanding)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle>Debtors</CardTitle>
          <div className="flex items-center gap-2">
            <p className="text-sm text-muted-foreground">
              {debtors.data?.totals.students ?? 0} students ·{' '}
              {naira(debtors.data?.totals.balance ?? 0)} owed
            </p>
            <Button
              variant="secondary"
              onClick={() =>
                downloadCsv('fee-debtors.csv', [
                  ['Student', 'Reg number', 'Class', 'Invoices', 'Expected', 'Paid', 'Balance'],
                  ...(debtors.data?.rows ?? []).map((row) => [
                    row.name,
                    row.regNumber ?? '',
                    row.levelName && row.className
                      ? `${row.levelName} ${row.className}`
                      : 'Unassigned',
                    row.invoices,
                    row.expected / 100,
                    row.paid / 100,
                    row.balance / 100,
                  ]),
                ])
              }
              disabled={(debtors.data?.rows ?? []).length === 0}
            >
              Export CSV
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>Class</TableHead>
                <TableHead>Balance</TableHead>
                <TableHead className="text-right">Statement</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(debtors.data?.rows ?? []).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground">
                    No outstanding balances
                  </TableCell>
                </TableRow>
              ) : (
                debtors.data?.rows.map((row) => (
                  <TableRow key={row.studentId}>
                    <TableCell>
                      <p className="font-medium">{row.name}</p>
                      <p className="font-mono text-xs text-muted-foreground">
                        {row.regNumber ?? 'No reg number'}
                      </p>
                    </TableCell>
                    <TableCell>
                      {row.levelName && row.className
                        ? `${row.levelName} ${row.className}`
                        : 'Unassigned'}
                    </TableCell>
                    <TableCell className="font-medium">{naira(row.balance)}</TableCell>
                    <TableCell className="text-right">
                      <Link
                        to={`/admin/fees/debtors/${row.studentId}/statement${
                          termId ? `?termId=${termId}` : ''
                        }`}
                        className="inline-flex h-11 items-center gap-2 rounded-md px-3 text-sm font-medium text-primary hover:bg-muted"
                      >
                        <FileText className="size-4" aria-hidden="true" />
                        View
                      </Link>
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

type Expense = {
  id: string;
  title: string;
  category: string | null;
  amountKobo: number;
  spentAt: string;
  notes: string | null;
};

type Expenses = { rows: Expense[]; total: number };

function ExpensesCard() {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [spentAt, setSpentAt] = useState(() => new Date().toISOString().slice(0, 10));

  const expenses = useQuery({
    queryKey: ['expenses'],
    queryFn: () => apiFetch<Expenses>('/api/fees/expenses'),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['expenses'] });

  const create = useMutation({
    mutationFn: () =>
      apiFetch('/api/fees/expenses', {
        method: 'POST',
        body: JSON.stringify({
          title,
          ...(category ? { category } : {}),
          amountKobo: Math.round(Number(amount) * 100),
          spentAt,
        }),
      }),
    onSuccess: () => {
      setTitle('');
      setCategory('');
      setAmount('');
      refresh();
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/fees/expenses/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle>Expenses</CardTitle>
        <p className="text-sm text-muted-foreground">
          Total {naira(expenses.data?.total ?? 0)}
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Title</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(expenses.data?.rows ?? []).length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-muted-foreground">
                  No expenses recorded
                </TableCell>
              </TableRow>
            ) : (
              expenses.data?.rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>{row.spentAt}</TableCell>
                  <TableCell className="font-medium">{row.title}</TableCell>
                  <TableCell>{row.category ?? '-'}</TableCell>
                  <TableCell>{naira(row.amountKobo)}</TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete expense ${row.title}`}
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

        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            create.mutate();
          }}
        >
          <Input
            aria-label="Expense title"
            placeholder="Title"
            className="min-w-40 flex-1"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            required
          />
          <Input
            aria-label="Expense category"
            placeholder="Category"
            className="w-36"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          />
          <Input
            aria-label="Expense amount in Naira"
            type="number"
            min={1}
            step="0.01"
            placeholder="Amount"
            className="w-32"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            required
          />
          <Input
            aria-label="Expense date"
            type="date"
            className="w-44"
            value={spentAt}
            onChange={(event) => setSpentAt(event.target.value)}
          />
          <Button type="submit" disabled={create.isPending}>
            <Plus className="size-4" aria-hidden="true" />
            Add expense
          </Button>
        </form>

        {create.error ? (
          <p role="alert" className="text-sm text-destructive">
            {create.error instanceof ApiError ? create.error.message : 'Could not save'}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

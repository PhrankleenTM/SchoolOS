import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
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

type Account = { id: string; code: string; name: string; type: string; active: boolean };
type BankAccount = {
  id: string;
  name: string;
  bankName: string | null;
  accountNumber: string | null;
  ledgerAccountId: string;
  ledgerCode: string;
  ledgerName: string;
};
type StatementLine = {
  id: string;
  statementDate: string;
  description: string;
  amountKobo: number;
  reference: string | null;
  journalEntryId: string | null;
  reconciledAt: string | null;
};
type Candidate = {
  entryId: string;
  entryDate: string;
  description: string;
  amountKobo: number;
};
type Reconciliation = {
  ledgerBalanceKobo: number;
  statementBalanceKobo: number;
  reconciledKobo: number;
  differenceKobo: number;
};

const naira = (kobo: number) =>
  `₦${(kobo / 100).toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;
const today = () => new Date().toISOString().slice(0, 10);

export function BankPage() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState('');
  const [accountForm, setAccountForm] = useState({
    name: '',
    bankName: '',
    accountNumber: '',
    ledgerAccountId: '',
  });
  const [lineForm, setLineForm] = useState({
    statementDate: today(),
    description: '',
    amount: '',
    reference: '',
  });

  const ledgerAccounts = useQuery({
    queryKey: ['ledger-accounts'],
    queryFn: () => apiFetch<Account[]>('/api/ledger/accounts'),
  });
  const bankAccounts = useQuery({
    queryKey: ['bank-accounts'],
    queryFn: () => apiFetch<BankAccount[]>('/api/ledger/bank-accounts'),
  });

  const bankId = selectedId || bankAccounts.data?.[0]?.id || '';

  const lines = useQuery({
    queryKey: ['bank-lines', bankId],
    queryFn: () => apiFetch<StatementLine[]>(`/api/ledger/bank-accounts/${bankId}/lines`),
    enabled: Boolean(bankId),
  });
  const candidates = useQuery({
    queryKey: ['bank-candidates', bankId],
    queryFn: () => apiFetch<Candidate[]>(`/api/ledger/bank-accounts/${bankId}/candidates`),
    enabled: Boolean(bankId),
  });
  const reconciliation = useQuery({
    queryKey: ['bank-reconciliation', bankId],
    queryFn: () => apiFetch<Reconciliation>(`/api/ledger/bank-accounts/${bankId}/reconciliation`),
    enabled: Boolean(bankId),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['bank-accounts'] });
    queryClient.invalidateQueries({ queryKey: ['bank-lines'] });
    queryClient.invalidateQueries({ queryKey: ['bank-candidates'] });
    queryClient.invalidateQueries({ queryKey: ['bank-reconciliation'] });
  };

  const addAccount = useMutation({
    mutationFn: () =>
      apiFetch('/api/ledger/bank-accounts', {
        method: 'POST',
        body: JSON.stringify(accountForm),
      }),
    onSuccess: () => {
      setAccountForm({ name: '', bankName: '', accountNumber: '', ledgerAccountId: '' });
      refresh();
    },
  });

  const addLine = useMutation({
    mutationFn: () =>
      apiFetch(`/api/ledger/bank-accounts/${bankId}/lines`, {
        method: 'POST',
        body: JSON.stringify({
          statementDate: lineForm.statementDate,
          description: lineForm.description,
          amountKobo: Math.round(Number(lineForm.amount || 0) * 100),
          ...(lineForm.reference ? { reference: lineForm.reference } : {}),
        }),
      }),
    onSuccess: () => {
      setLineForm({ statementDate: today(), description: '', amount: '', reference: '' });
      refresh();
    },
  });

  const updateLine = useMutation({
    mutationFn: ({
      id,
      ...changes
    }: {
      id: string;
      journalEntryId?: string | null;
      reconciled?: boolean;
    }) =>
      apiFetch(`/api/ledger/bank-lines/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(changes),
      }),
    onSuccess: refresh,
  });

  const removeLine = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/ledger/bank-lines/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  const bankAccount = (bankAccounts.data ?? []).find((row) => row.id === bankId);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Bank reconciliation</h1>
        <p className="text-muted-foreground">
          Match bank statement lines to journal entries and reconcile the balance.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Bank accounts</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {(bankAccounts.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">No bank accounts yet.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {(bankAccounts.data ?? []).map((row) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => setSelectedId(row.id)}
                  className={
                    row.id === bankId
                      ? 'rounded-md bg-primary px-3 py-2 text-sm font-medium text-on-primary'
                      : 'rounded-md border border-border bg-card px-3 py-2 text-sm hover:bg-muted'
                  }
                >
                  {row.name}
                  <span className="ml-2 text-xs opacity-80">
                    {row.ledgerCode} · {row.ledgerName}
                  </span>
                </button>
              ))}
            </div>
          )}

          <form
            className="grid gap-2 sm:grid-cols-5"
            onSubmit={(event) => {
              event.preventDefault();
              addAccount.mutate();
            }}
          >
            <Input
              aria-label="Bank account name"
              placeholder="Name, e.g. Main account"
              value={accountForm.name}
              onChange={(event) =>
                setAccountForm({ ...accountForm, name: event.target.value })
              }
              required
            />
            <Input
              aria-label="Bank name"
              placeholder="Bank"
              value={accountForm.bankName}
              onChange={(event) =>
                setAccountForm({ ...accountForm, bankName: event.target.value })
              }
            />
            <Input
              aria-label="Bank account number"
              placeholder="Account number"
              value={accountForm.accountNumber}
              onChange={(event) =>
                setAccountForm({ ...accountForm, accountNumber: event.target.value })
              }
            />
            <select
              aria-label="Linked ledger account"
              className="h-11 rounded-md border border-border bg-card px-3 text-sm"
              value={accountForm.ledgerAccountId}
              onChange={(event) =>
                setAccountForm({ ...accountForm, ledgerAccountId: event.target.value })
              }
              required
            >
              <option value="">Ledger account</option>
              {(ledgerAccounts.data ?? [])
                .filter((row) => row.active)
                .map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.code} · {row.name}
                  </option>
                ))}
            </select>
            <Button type="submit" loading={addAccount.isPending}>
              <Plus className="size-4" aria-hidden="true" />
              Add bank
            </Button>
            {addAccount.error ? (
              <p role="alert" className="text-sm text-destructive sm:col-span-5">
                {addAccount.error instanceof ApiError
                  ? addAccount.error.message
                  : 'Could not add the bank account'}
              </p>
            ) : null}
          </form>
        </CardContent>
      </Card>

      {bankId && bankAccount ? (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            {[
              ['Ledger balance', reconciliation.data?.ledgerBalanceKobo ?? 0],
              ['Statement balance', reconciliation.data?.statementBalanceKobo ?? 0],
              ['Reconciled', reconciliation.data?.reconciledKobo ?? 0],
              ['Difference', reconciliation.data?.differenceKobo ?? 0],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-lg border border-border bg-card p-4">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {label}
                </p>
                <p
                  className={`mt-1 font-heading text-lg font-semibold ${
                    label === 'Difference' && Number(value) !== 0 ? 'text-destructive' : ''
                  }`}
                >
                  {naira(Number(value))}
                </p>
              </div>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Statement lines · {bankAccount.name}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Matched entry</TableHead>
                    <TableHead className="text-right">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(lines.data ?? []).length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-muted-foreground">
                        No statement lines. Add one below.
                      </TableCell>
                    </TableRow>
                  ) : (
                    (lines.data ?? []).map((row) => (
                      <TableRow key={row.id}>
                        <TableCell className="text-xs">{row.statementDate}</TableCell>
                        <TableCell>
                          {row.description}
                          {row.reference ? (
                            <span className="block text-xs text-muted-foreground">
                              {row.reference}
                            </span>
                          ) : null}
                        </TableCell>
                        <TableCell
                          className={`text-right font-mono ${
                            row.amountKobo < 0 ? 'text-destructive' : ''
                          }`}
                        >
                          {naira(row.amountKobo)}
                        </TableCell>
                        <TableCell>
                          <select
                            aria-label={`Match ${row.description}`}
                            className="h-9 max-w-56 rounded-md border border-border bg-card px-2 text-xs"
                            value={row.journalEntryId ?? ''}
                            onChange={(event) =>
                              updateLine.mutate({
                                id: row.id,
                                journalEntryId: event.target.value || null,
                              })
                            }
                          >
                            <option value="">Not matched</option>
                            {(candidates.data ?? []).map((candidate) => (
                              <option key={candidate.entryId} value={candidate.entryId}>
                                {candidate.entryDate} · {candidate.description} ·{' '}
                                {naira(candidate.amountKobo)}
                              </option>
                            ))}
                          </select>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant={row.reconciledAt ? 'ghost' : 'secondary'}
                              className="h-9 px-2 text-xs"
                              onClick={() =>
                                updateLine.mutate({ id: row.id, reconciled: !row.reconciledAt })
                              }
                            >
                              {row.reconciledAt ? 'Reconciled' : 'Reconcile'}
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Delete ${row.description}`}
                              onClick={() => removeLine.mutate(row.id)}
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>

              <form
                className="grid gap-2 sm:grid-cols-5"
                onSubmit={(event) => {
                  event.preventDefault();
                  addLine.mutate();
                }}
              >
                <Input
                  aria-label="Statement date"
                  type="date"
                  value={lineForm.statementDate}
                  onChange={(event) =>
                    setLineForm({ ...lineForm, statementDate: event.target.value })
                  }
                />
                <Input
                  aria-label="Statement description"
                  placeholder="Description"
                  value={lineForm.description}
                  onChange={(event) =>
                    setLineForm({ ...lineForm, description: event.target.value })
                  }
                  required
                />
                <Input
                  aria-label="Statement amount"
                  type="number"
                  step="0.01"
                  placeholder="Amount (negative for out)"
                  value={lineForm.amount}
                  onChange={(event) => setLineForm({ ...lineForm, amount: event.target.value })}
                  required
                />
                <Input
                  aria-label="Statement reference"
                  placeholder="Reference"
                  value={lineForm.reference}
                  onChange={(event) =>
                    setLineForm({ ...lineForm, reference: event.target.value })
                  }
                />
                <Button type="submit" loading={addLine.isPending}>
                  Add line
                </Button>
              </form>
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}

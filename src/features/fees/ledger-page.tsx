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
import { cn } from '../../lib/cn';

type Account = { id: string; code: string; name: string; type: string; active: boolean };
type Line = {
  id: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  debitKobo: number;
  creditKobo: number;
  memo: string | null;
};
type Entry = {
  id: string;
  entryDate: string;
  reference: string | null;
  description: string;
  createdAt: string;
  lines: Line[];
};
type TrialRow = {
  accountId: string;
  code: string;
  name: string;
  type: string;
  debit: number;
  credit: number;
  balanceKobo: number;
};
type TrialBalance = { accounts: TrialRow[]; totals: { debit: number; credit: number } };
type ProfitLoss = {
  income: { code: string; name: string; amountKobo: number }[];
  expense: { code: string; name: string; amountKobo: number }[];
  totals: { incomeKobo: number; expenseKobo: number; netKobo: number };
};
type BudgetRow = {
  id: string;
  accountId: string;
  code: string;
  name: string;
  type: string;
  period: string;
  amountKobo: number;
};

type LineDraft = { accountId: string; debit: string; credit: string; memo: string };

const TABS = ['Accounts', 'Journal', 'Reports'] as const;
type Tab = (typeof TABS)[number];

const naira = (kobo: number) =>
  `₦${(kobo / 100).toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;

const today = () => new Date().toISOString().slice(0, 10);

export function LedgerPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('Accounts');
  const [accountForm, setAccountForm] = useState({ code: '', name: '', type: 'asset' });
  const [entryForm, setEntryForm] = useState({
    entryDate: today(),
    reference: '',
    description: '',
  });
  const [lines, setLines] = useState<LineDraft[]>([
    { accountId: '', debit: '', credit: '', memo: '' },
    { accountId: '', debit: '', credit: '', memo: '' },
  ]);
  const [range, setRange] = useState({ from: '', to: '' });
  const [budgetPeriod, setBudgetPeriod] = useState('');
  const [budgetForm, setBudgetForm] = useState({ accountId: '', amount: '' });

  const accounts = useQuery({
    queryKey: ['ledger-accounts'],
    queryFn: () => apiFetch<Account[]>('/api/ledger/accounts'),
  });
  const entries = useQuery({
    queryKey: ['ledger-entries'],
    queryFn: () => apiFetch<Entry[]>('/api/ledger/entries'),
  });
  const trialBalance = useQuery({
    queryKey: ['ledger-tb', range.from, range.to],
    queryFn: () => {
      const params = new URLSearchParams();
      if (range.from) params.set('from', range.from);
      if (range.to) params.set('to', range.to);
      return apiFetch<TrialBalance>(`/api/ledger/reports/trial-balance?${params.toString()}`);
    },
    enabled: tab === 'Reports',
  });
  const profitLoss = useQuery({
    queryKey: ['ledger-pl', range.from, range.to],
    queryFn: () => {
      const params = new URLSearchParams();
      if (range.from) params.set('from', range.from);
      if (range.to) params.set('to', range.to);
      return apiFetch<ProfitLoss>(`/api/ledger/reports/profit-loss?${params.toString()}`);
    },
    enabled: tab === 'Reports',
  });
  const budgets = useQuery({
    queryKey: ['ledger-budgets', budgetPeriod],
    queryFn: () =>
      apiFetch<BudgetRow[]>(
        `/api/ledger/budgets${budgetPeriod ? `?period=${encodeURIComponent(budgetPeriod)}` : ''}`,
      ),
    enabled: tab === 'Reports',
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['ledger-accounts'] });
    queryClient.invalidateQueries({ queryKey: ['ledger-entries'] });
    queryClient.invalidateQueries({ queryKey: ['ledger-tb'] });
    queryClient.invalidateQueries({ queryKey: ['ledger-pl'] });
  };

  const addAccount = useMutation({
    mutationFn: () =>
      apiFetch('/api/ledger/accounts', {
        method: 'POST',
        body: JSON.stringify(accountForm),
      }),
    onSuccess: () => {
      setAccountForm({ code: '', name: '', type: 'asset' });
      refresh();
    },
  });

  const toggleAccount = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      apiFetch(`/api/ledger/accounts/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active }),
      }),
    onSuccess: refresh,
  });

  const debitTotal = lines.reduce((sum, line) => sum + Math.round(Number(line.debit || 0) * 100), 0);
  const creditTotal = lines.reduce(
    (sum, line) => sum + Math.round(Number(line.credit || 0) * 100),
    0,
  );
  const balanced = debitTotal > 0 && debitTotal === creditTotal;

  const addEntry = useMutation({
    mutationFn: () =>
      apiFetch('/api/ledger/entries', {
        method: 'POST',
        body: JSON.stringify({
          ...entryForm,
          ...(entryForm.reference ? { reference: entryForm.reference } : {}),
          lines: lines.map((line) => ({
            accountId: line.accountId,
            debitKobo: Math.round(Number(line.debit || 0) * 100),
            creditKobo: Math.round(Number(line.credit || 0) * 100),
            ...(line.memo ? { memo: line.memo } : {}),
          })),
        }),
      }),
    onSuccess: () => {
      setEntryForm({ entryDate: today(), reference: '', description: '' });
      setLines([
        { accountId: '', debit: '', credit: '', memo: '' },
        { accountId: '', debit: '', credit: '', memo: '' },
      ]);
      refresh();
    },
  });

  const removeEntry = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/ledger/entries/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  const saveBudget = useMutation({
    mutationFn: () =>
      apiFetch('/api/ledger/budgets', {
        method: 'POST',
        body: JSON.stringify({
          accountId: budgetForm.accountId,
          period: budgetPeriod,
          amountKobo: Math.round(Number(budgetForm.amount || 0) * 100),
        }),
      }),
    onSuccess: () => {
      setBudgetForm({ accountId: '', amount: '' });
      queryClient.invalidateQueries({ queryKey: ['ledger-budgets'] });
    },
  });

  const removeBudget = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/ledger/budgets/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['ledger-budgets'] }),
  });

  const accountOptions = (accounts.data ?? []).filter((account) => account.active);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Ledger</h1>
        <p className="text-muted-foreground">
          Double-entry accounts, journal entries, trial balance and profit and loss.
        </p>
      </div>

      <div role="tablist" aria-label="Ledger sections" className="flex flex-wrap gap-1">
        {TABS.map((item) => (
          <button
            key={item}
            role="tab"
            aria-selected={tab === item}
            onClick={() => setTab(item)}
            className={cn(
              'rounded-md px-3 py-2 text-sm font-medium transition-colors',
              tab === item
                ? 'bg-primary text-on-primary'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            {item}
          </button>
        ))}
      </div>

      {tab === 'Accounts' ? (
        <Card>
          <CardHeader>
            <CardTitle>Chart of accounts</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(accounts.data ?? []).length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-muted-foreground">
                      No accounts yet. Add your first one below.
                    </TableCell>
                  </TableRow>
                ) : (
                  (accounts.data ?? []).map((account) => (
                    <TableRow key={account.id}>
                      <TableCell className="font-mono">{account.code}</TableCell>
                      <TableCell>{account.name}</TableCell>
                      <TableCell className="capitalize">{account.type}</TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          onClick={() =>
                            toggleAccount.mutate({ id: account.id, active: !account.active })
                          }
                        >
                          {account.active ? 'Active' : 'Inactive'}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>

            <form
              className="grid gap-2 sm:grid-cols-4"
              onSubmit={(event) => {
                event.preventDefault();
                addAccount.mutate();
              }}
            >
              <Input
                aria-label="Account code"
                placeholder="Code, e.g. 1000"
                value={accountForm.code}
                onChange={(event) => setAccountForm({ ...accountForm, code: event.target.value })}
                required
              />
              <Input
                aria-label="Account name"
                placeholder="Account name"
                value={accountForm.name}
                onChange={(event) => setAccountForm({ ...accountForm, name: event.target.value })}
                required
              />
              <select
                aria-label="Account type"
                className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                value={accountForm.type}
                onChange={(event) => setAccountForm({ ...accountForm, type: event.target.value })}
              >
                <option value="asset">Asset</option>
                <option value="liability">Liability</option>
                <option value="equity">Equity</option>
                <option value="income">Income</option>
                <option value="expense">Expense</option>
              </select>
              <Button type="submit" loading={addAccount.isPending}>
                <Plus className="size-4" aria-hidden="true" />
                Add account
              </Button>
              {addAccount.error ? (
                <p role="alert" className="text-sm text-destructive sm:col-span-4">
                  {addAccount.error instanceof ApiError
                    ? addAccount.error.message
                    : 'Could not add the account'}
                </p>
              ) : null}
            </form>
          </CardContent>
        </Card>
      ) : null}

      {tab === 'Journal' ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle>New journal entry</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="grid gap-2 sm:grid-cols-3">
                <Input
                  aria-label="Entry date"
                  type="date"
                  value={entryForm.entryDate}
                  onChange={(event) =>
                    setEntryForm({ ...entryForm, entryDate: event.target.value })
                  }
                />
                <Input
                  aria-label="Entry description"
                  placeholder="What is this for?"
                  value={entryForm.description}
                  onChange={(event) =>
                    setEntryForm({ ...entryForm, description: event.target.value })
                  }
                />
                <Input
                  aria-label="Reference"
                  placeholder="Reference (optional)"
                  value={entryForm.reference}
                  onChange={(event) =>
                    setEntryForm({ ...entryForm, reference: event.target.value })
                  }
                />
              </div>

              <div className="flex flex-col gap-2">
                {lines.map((line, index) => (
                  <div key={index} className="grid gap-2 sm:grid-cols-[1fr_7rem_7rem_1fr_auto]">
                    <select
                      aria-label={`Line ${index + 1} account`}
                      className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                      value={line.accountId}
                      onChange={(event) =>
                        setLines(
                          lines.map((row, i) =>
                            i === index ? { ...row, accountId: event.target.value } : row,
                          ),
                        )
                      }
                    >
                      <option value="">Select account</option>
                      {accountOptions.map((account) => (
                        <option key={account.id} value={account.id}>
                          {account.code} · {account.name}
                        </option>
                      ))}
                    </select>
                    <Input
                      aria-label={`Line ${index + 1} debit`}
                      type="number"
                      min={0}
                      step="0.01"
                      placeholder="Debit"
                      value={line.debit}
                      onChange={(event) =>
                        setLines(
                          lines.map((row, i) =>
                            i === index
                              ? { ...row, debit: event.target.value, credit: '' }
                              : row,
                          ),
                        )
                      }
                    />
                    <Input
                      aria-label={`Line ${index + 1} credit`}
                      type="number"
                      min={0}
                      step="0.01"
                      placeholder="Credit"
                      value={line.credit}
                      onChange={(event) =>
                        setLines(
                          lines.map((row, i) =>
                            i === index
                              ? { ...row, credit: event.target.value, debit: '' }
                              : row,
                          ),
                        )
                      }
                    />
                    <Input
                      aria-label={`Line ${index + 1} memo`}
                      placeholder="Memo (optional)"
                      value={line.memo}
                      onChange={(event) =>
                        setLines(
                          lines.map((row, i) =>
                            i === index ? { ...row, memo: event.target.value } : row,
                          ),
                        )
                      }
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove line ${index + 1}`}
                      disabled={lines.length <= 2}
                      onClick={() => setLines(lines.filter((_, i) => i !== index))}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                ))}
                <div>
                  <Button
                    variant="secondary"
                    onClick={() =>
                      setLines([
                        ...lines,
                        { accountId: '', debit: '', credit: '', memo: '' },
                      ])
                    }
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    Add line
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <p className={balanced ? 'text-muted-foreground' : 'text-destructive'}>
                  Debit {naira(debitTotal)} · Credit {naira(creditTotal)} ·{' '}
                  {balanced ? 'balanced' : `difference ${naira(debitTotal - creditTotal)}`}
                </p>
                <Button
                  onClick={() => addEntry.mutate()}
                  loading={addEntry.isPending}
                  disabled={!balanced || !entryForm.description.trim()}
                >
                  Post entry
                </Button>
              </div>
              {addEntry.error ? (
                <p role="alert" className="text-sm text-destructive">
                  {addEntry.error instanceof ApiError
                    ? addEntry.error.message
                    : 'Could not post the entry'}
                </p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Journal</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {(entries.data ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">No entries yet.</p>
              ) : (
                (entries.data ?? []).map((entry) => (
                  <div key={entry.id} className="rounded-md border border-border p-3 text-sm">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-medium">{entry.description}</p>
                        <p className="text-xs text-muted-foreground">
                          {entry.entryDate}
                          {entry.reference ? ` · ${entry.reference}` : ''}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete ${entry.description}`}
                        onClick={() => removeEntry.mutate(entry.id)}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                    <table className="mt-2 w-full text-xs">
                      <thead>
                        <tr className="text-left text-muted-foreground">
                          <th className="py-1 font-medium">Account</th>
                          <th className="py-1 text-right font-medium">Debit</th>
                          <th className="py-1 text-right font-medium">Credit</th>
                        </tr>
                      </thead>
                      <tbody>
                        {entry.lines.map((line) => (
                          <tr key={line.id}>
                            <td className="py-0.5">
                              {line.accountCode} · {line.accountName}
                            </td>
                            <td className="py-0.5 text-right font-mono">
                              {line.debitKobo ? naira(line.debitKobo) : '-'}
                            </td>
                            <td className="py-0.5 text-right font-mono">
                              {line.creditKobo ? naira(line.creditKobo) : '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </>
      ) : null}

      {tab === 'Reports' ? (
        <>
          <Card>
            <CardContent className="flex flex-wrap items-end gap-3 pt-6">
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium" htmlFor="ledger-from">
                  From
                </label>
                <Input
                  id="ledger-from"
                  type="date"
                  value={range.from}
                  onChange={(event) => setRange({ ...range, from: event.target.value })}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium" htmlFor="ledger-to">
                  To
                </label>
                <Input
                  id="ledger-to"
                  type="date"
                  value={range.to}
                  onChange={(event) => setRange({ ...range, to: event.target.value })}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Leave both empty for all entries.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Trial balance</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Code</TableHead>
                    <TableHead>Account</TableHead>
                    <TableHead className="text-right">Debit</TableHead>
                    <TableHead className="text-right">Credit</TableHead>
                    <TableHead className="text-right">Balance</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(trialBalance.data?.accounts ?? []).length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-muted-foreground">
                        Nothing posted in this range.
                      </TableCell>
                    </TableRow>
                  ) : (
                    trialBalance.data?.accounts.map((row) => (
                      <TableRow key={row.accountId}>
                        <TableCell className="font-mono">{row.code}</TableCell>
                        <TableCell>{row.name}</TableCell>
                        <TableCell className="text-right font-mono">
                          {naira(row.debit)}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {naira(row.credit)}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {naira(row.balanceKobo)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                  <TableRow>
                    <TableCell colSpan={2} className="font-medium">
                      Totals
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {naira(trialBalance.data?.totals.debit ?? 0)}
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {naira(trialBalance.data?.totals.credit ?? 0)}
                    </TableCell>
                    <TableCell />
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Profit and loss</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              <p className="font-medium">Income</p>
              {(profitLoss.data?.income ?? []).length === 0 ? (
                <p className="text-muted-foreground">No income posted.</p>
              ) : (
                (profitLoss.data?.income ?? []).map((row) => (
                  <div key={row.code} className="flex justify-between">
                    <span>
                      {row.code} · {row.name}
                    </span>
                    <span className="font-mono">{naira(row.amountKobo)}</span>
                  </div>
                ))
              )}
              <p className="mt-2 font-medium">Expenses</p>
              {(profitLoss.data?.expense ?? []).length === 0 ? (
                <p className="text-muted-foreground">No expenses posted.</p>
              ) : (
                (profitLoss.data?.expense ?? []).map((row) => (
                  <div key={row.code} className="flex justify-between">
                    <span>
                      {row.code} · {row.name}
                    </span>
                    <span className="font-mono">{naira(row.amountKobo)}</span>
                  </div>
                ))
              )}
              <div className="mt-2 flex justify-between border-t border-border pt-2 font-medium">
                <span>Net</span>
                <span
                  className={
                    (profitLoss.data?.totals.netKobo ?? 0) < 0 ? 'text-destructive' : ''
                  }
                >
                  {naira(profitLoss.data?.totals.netKobo ?? 0)}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Budgets</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              <div className="flex flex-wrap items-end gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium" htmlFor="budget-period">
                    Period
                  </label>
                  <Input
                    id="budget-period"
                    placeholder="e.g. 2026/2027-first"
                    value={budgetPeriod}
                    onChange={(event) => setBudgetPeriod(event.target.value)}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Any label you like; actuals come from the date range above.
                </p>
              </div>

              {(budgets.data ?? []).length === 0 ? (
                <p className="text-muted-foreground">No budgets for this period.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Account</TableHead>
                      <TableHead className="text-right">Budget</TableHead>
                      <TableHead className="text-right">Actual</TableHead>
                      <TableHead className="text-right">Remaining</TableHead>
                      <TableHead />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(budgets.data ?? []).map((row) => {
                      const account = trialBalance.data?.accounts.find(
                        (entry) => entry.accountId === row.accountId,
                      );
                      const actual = account
                        ? row.type === 'income'
                          ? -account.balanceKobo
                          : account.balanceKobo
                        : 0;
                      return (
                        <TableRow key={row.id}>
                          <TableCell>
                            {row.code} · {row.name}
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {naira(row.amountKobo)}
                          </TableCell>
                          <TableCell className="text-right font-mono">{naira(actual)}</TableCell>
                          <TableCell
                            className={`text-right font-mono ${
                              row.amountKobo - actual < 0 ? 'text-destructive' : ''
                            }`}
                          >
                            {naira(row.amountKobo - actual)}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Delete budget for ${row.name}`}
                              onClick={() => removeBudget.mutate(row.id)}
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}

              <form
                className="flex flex-wrap items-end gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  saveBudget.mutate();
                }}
              >
                <select
                  aria-label="Budget account"
                  className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                  value={budgetForm.accountId}
                  onChange={(event) =>
                    setBudgetForm({ ...budgetForm, accountId: event.target.value })
                  }
                >
                  <option value="">Select account</option>
                  {accountOptions.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.code} · {account.name}
                    </option>
                  ))}
                </select>
                <Input
                  aria-label="Budget amount"
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder="Amount"
                  className="w-32"
                  value={budgetForm.amount}
                  onChange={(event) =>
                    setBudgetForm({ ...budgetForm, amount: event.target.value })
                  }
                />
                <Button
                  type="submit"
                  variant="secondary"
                  loading={saveBudget.isPending}
                  disabled={!budgetPeriod || !budgetForm.accountId || !budgetForm.amount}
                >
                  Save budget
                </Button>
              </form>
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}

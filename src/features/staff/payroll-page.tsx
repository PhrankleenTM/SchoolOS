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

type ContractRow = {
  id: string;
  userId: string;
  staffName: string;
  title: string;
  startDate: string;
  endDate: string | null;
  salaryKobo: number;
  status: string;
  notes: string | null;
};
type PayrollRow = {
  id: string;
  userId: string;
  staffName: string;
  period: string;
  grossKobo: number;
  deductionsKobo: number;
  netKobo: number;
  status: string;
  paidAt: string | null;
};
type StaffOption = { id: string; userId: string; name: string; role: string };

const naira = (kobo: number) =>
  `₦${(kobo / 100).toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;
const currentPeriod = () => new Date().toISOString().slice(0, 7);
const today = () => new Date().toISOString().slice(0, 10);

export function PayrollPage() {
  const queryClient = useQueryClient();
  const [period, setPeriod] = useState(currentPeriod());
  const [contractForm, setContractForm] = useState({
    userId: '',
    title: '',
    startDate: today(),
    endDate: '',
    salary: '',
  });
  const [deductions, setDeductions] = useState<Record<string, string>>({});

  const staff = useQuery({
    queryKey: ['staff-options'],
    queryFn: () =>
      apiFetch<{ rows: StaffOption[] }>('/api/staff?pageSize=50').then((data) => data.rows),
  });
  const contracts = useQuery({
    queryKey: ['staff-contracts'],
    queryFn: () => apiFetch<ContractRow[]>('/api/hr/contracts'),
  });
  const payroll = useQuery({
    queryKey: ['staff-payroll', period],
    queryFn: () => apiFetch<PayrollRow[]>(`/api/hr/payroll?period=${period}`),
  });

  const refreshContracts = () =>
    queryClient.invalidateQueries({ queryKey: ['staff-contracts'] });
  const refreshPayroll = () => queryClient.invalidateQueries({ queryKey: ['staff-payroll'] });

  const addContract = useMutation({
    mutationFn: () =>
      apiFetch('/api/hr/contracts', {
        method: 'POST',
        body: JSON.stringify({
          userId: contractForm.userId,
          title: contractForm.title,
          startDate: contractForm.startDate,
          ...(contractForm.endDate ? { endDate: contractForm.endDate } : {}),
          salaryKobo: Math.round(Number(contractForm.salary || 0) * 100),
        }),
      }),
    onSuccess: () => {
      setContractForm({ userId: '', title: '', startDate: today(), endDate: '', salary: '' });
      refreshContracts();
    },
  });

  const endContract = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/hr/contracts/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'ended' }),
      }),
    onSuccess: refreshContracts,
  });

  const removeContract = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/hr/contracts/${id}`, { method: 'DELETE' }),
    onSuccess: refreshContracts,
  });

  const generate = useMutation({
    mutationFn: () =>
      apiFetch<{ created: number; skipped: number }>('/api/hr/payroll/generate', {
        method: 'POST',
        body: JSON.stringify({ period }),
      }),
    onSuccess: refreshPayroll,
  });

  const updateSlip = useMutation({
    mutationFn: ({
      id,
      ...changes
    }: {
      id: string;
      deductionsKobo?: number;
      status?: 'draft' | 'paid';
    }) =>
      apiFetch(`/api/hr/payroll/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(changes),
      }),
    onSuccess: refreshPayroll,
  });

  const removeSlip = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/hr/payroll/${id}`, { method: 'DELETE' }),
    onSuccess: refreshPayroll,
  });

  const slips = payroll.data ?? [];
  const totals = slips.reduce(
    (sum, row) => ({
      gross: sum.gross + row.grossKobo,
      deductions: sum.deductions + row.deductionsKobo,
      net: sum.net + row.netKobo,
    }),
    { gross: 0, deductions: 0, net: 0 },
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Payroll</h1>
        <p className="text-muted-foreground">
          Staff contracts and monthly salary slips.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Contracts</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Staff</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Dates</TableHead>
                <TableHead className="text-right">Salary</TableHead>
                <TableHead className="text-right">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(contracts.data ?? []).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-muted-foreground">
                    No contracts yet.
                  </TableCell>
                </TableRow>
              ) : (
                (contracts.data ?? []).map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{row.staffName}</TableCell>
                    <TableCell>{row.title}</TableCell>
                    <TableCell className="text-xs">
                      {row.startDate} to {row.endDate ?? 'open'}
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {naira(row.salaryKobo)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <span className="text-xs capitalize text-muted-foreground">
                          {row.status}
                        </span>
                        {row.status === 'active' ? (
                          <Button
                            variant="ghost"
                            className="h-8 px-2 text-xs"
                            onClick={() => endContract.mutate(row.id)}
                          >
                            End
                          </Button>
                        ) : null}
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete contract for ${row.staffName}`}
                          onClick={() => removeContract.mutate(row.id)}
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
            className="grid gap-2 sm:grid-cols-6"
            onSubmit={(event) => {
              event.preventDefault();
              addContract.mutate();
            }}
          >
            <select
              aria-label="Contract staff"
              className="h-11 rounded-md border border-border bg-card px-3 text-sm"
              value={contractForm.userId}
              onChange={(event) =>
                setContractForm({ ...contractForm, userId: event.target.value })
              }
              required
            >
              <option value="">Staff member</option>
              {(staff.data ?? []).map((row) => (
                <option key={row.id} value={row.userId}>
                  {row.name}
                </option>
              ))}
            </select>
            <Input
              aria-label="Contract title"
              placeholder="Title, e.g. Teacher"
              value={contractForm.title}
              onChange={(event) =>
                setContractForm({ ...contractForm, title: event.target.value })
              }
              required
            />
            <Input
              aria-label="Contract start"
              type="date"
              value={contractForm.startDate}
              onChange={(event) =>
                setContractForm({ ...contractForm, startDate: event.target.value })
              }
            />
            <Input
              aria-label="Contract end"
              type="date"
              value={contractForm.endDate}
              onChange={(event) =>
                setContractForm({ ...contractForm, endDate: event.target.value })
              }
            />
            <Input
              aria-label="Monthly salary"
              type="number"
              min={0}
              step="0.01"
              placeholder="Monthly salary"
              value={contractForm.salary}
              onChange={(event) =>
                setContractForm({ ...contractForm, salary: event.target.value })
              }
            />
            <Button type="submit" loading={addContract.isPending}>
              <Plus className="size-4" aria-hidden="true" />
              Add contract
            </Button>
            {addContract.error ? (
              <p role="alert" className="text-sm text-destructive sm:col-span-6">
                {addContract.error instanceof ApiError
                  ? addContract.error.message
                  : 'Could not add the contract'}
              </p>
            ) : null}
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
          <CardTitle>Payroll</CardTitle>
          <div className="flex items-center gap-2">
            <Input
              aria-label="Payroll period"
              type="month"
              className="w-40"
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
            />
            <Button onClick={() => generate.mutate()} loading={generate.isPending}>
              Generate slips
            </Button>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {generate.data ? (
            <p className="text-sm text-muted-foreground">
              {generate.data.created} slip(s) created, {generate.data.skipped} already existed.
            </p>
          ) : null}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Staff</TableHead>
                <TableHead className="text-right">Gross</TableHead>
                <TableHead className="text-right">Deductions</TableHead>
                <TableHead className="text-right">Net</TableHead>
                <TableHead className="text-right">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {slips.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-muted-foreground">
                    No slips for {period}. Generate them from active contracts.
                  </TableCell>
                </TableRow>
              ) : (
                slips.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{row.staffName}</TableCell>
                    <TableCell className="text-right font-mono">
                      {naira(row.grossKobo)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Input
                          aria-label={`Deductions for ${row.staffName}`}
                          type="number"
                          min={0}
                          step="0.01"
                          className="h-9 w-24"
                          value={deductions[row.id] ?? String(row.deductionsKobo / 100)}
                          onChange={(event) =>
                            setDeductions({ ...deductions, [row.id]: event.target.value })
                          }
                        />
                        <Button
                          variant="ghost"
                          className="h-8 px-2 text-xs"
                          onClick={() =>
                            updateSlip.mutate({
                              id: row.id,
                              deductionsKobo: Math.round(
                                Number(deductions[row.id] ?? row.deductionsKobo / 100) * 100,
                              ),
                            })
                          }
                        >
                          Save
                        </Button>
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {naira(row.netKobo)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <span className="text-xs capitalize text-muted-foreground">
                          {row.status}
                        </span>
                        <Button
                          variant="ghost"
                          className="h-8 px-2 text-xs"
                          onClick={() =>
                            updateSlip.mutate({
                              id: row.id,
                              status: row.status === 'paid' ? 'draft' : 'paid',
                            })
                          }
                        >
                          {row.status === 'paid' ? 'Reopen' : 'Mark paid'}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete slip for ${row.staffName}`}
                          onClick={() => removeSlip.mutate(row.id)}
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
              <TableRow>
                <TableCell className="font-medium">Totals</TableCell>
                <TableCell className="text-right font-mono">{naira(totals.gross)}</TableCell>
                <TableCell className="text-right font-mono">
                  {naira(totals.deductions)}
                </TableCell>
                <TableCell className="text-right font-mono">{naira(totals.net)}</TableCell>
                <TableCell />
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

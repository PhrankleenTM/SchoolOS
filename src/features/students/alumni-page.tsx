import { useQuery } from '@tanstack/react-query';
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
import { apiFetch } from '../../lib/api';
import { useDebounced } from '../../lib/use-debounced';

type AlumniRow = {
  id: string;
  name: string;
  regNumber: string | null;
  email: string | null;
  phone: string | null;
  gender: string | null;
  admissionDate: string | null;
  status: string;
  className: string | null;
  levelName: string | null;
};

type AlumniResponse = {
  rows: AlumniRow[];
  total: number;
  page: number;
  pageSize: number;
};

export function AlumniPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const term = useDebounced(search);
  const pageSize = 10;

  const alumni = useQuery({
    queryKey: ['alumni', term, page],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
      });
      if (term) params.set('search', term);
      return apiFetch<AlumniResponse>(`/api/alumni?${params.toString()}`);
    },
  });

  const rows = alumni.data?.rows ?? [];
  const total = alumni.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Alumni</h1>
        <p className="text-muted-foreground">
          Students who have graduated, with their last class and contact details.
        </p>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between gap-3">
          <CardTitle>Graduates</CardTitle>
          <Input
            aria-label="Search alumni"
            placeholder="Search name or reg number"
            className="max-w-xs"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Reg number</TableHead>
                  <TableHead>Last class</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Admitted</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {alumni.isLoading ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-muted-foreground">
                      Loading alumni...
                    </TableCell>
                  </TableRow>
                ) : rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-muted-foreground">
                      No graduated students yet. A student appears here once their status is
                      graduated.
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell>
                        <Link
                          to={`/admin/students/${row.id}`}
                          className="font-medium text-primary underline"
                        >
                          {row.name}
                        </Link>
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {row.regNumber ?? '-'}
                      </TableCell>
                      <TableCell>
                        {row.levelName && row.className
                          ? `${row.levelName} ${row.className}`
                          : '-'}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {[row.email, row.phone].filter(Boolean).join(' · ') || '-'}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {row.admissionDate ?? '-'}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
            <span>
              {total} graduate{total === 1 ? '' : 's'} · page {page} of {pages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                disabled={page >= pages}
                onClick={() => setPage((value) => value + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

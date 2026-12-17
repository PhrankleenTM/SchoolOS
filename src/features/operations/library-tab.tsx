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
import { apiFetch, day, errorMessage, naira, useStudentOptions } from './shared';

type Book = {
  id: string;
  title: string;
  author: string | null;
  copies: number;
  onLoan: number;
};

type Loan = {
  id: string;
  bookTitle: string;
  studentName: string;
  regNumber: string | null;
  borrowedAt: string;
  dueAt: string;
  returnedAt: string | null;
  fineKobo: number;
  overdueDays: number;
  estimatedFineKobo: number;
};

export function LibraryTab() {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [copies, setCopies] = useState('1');
  const [bookId, setBookId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [dueAt, setDueAt] = useState('');

  const books = useQuery({
    queryKey: ['library-books'],
    queryFn: () => apiFetch<Book[]>('/api/operations/library/books'),
  });
  const loans = useQuery({
    queryKey: ['library-loans'],
    queryFn: () => apiFetch<Loan[]>('/api/operations/library/loans'),
  });
  const students = useStudentOptions();

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['library-books'] });
    queryClient.invalidateQueries({ queryKey: ['library-loans'] });
  };

  const addBook = useMutation({
    mutationFn: () =>
      apiFetch('/api/operations/library/books', {
        method: 'POST',
        body: JSON.stringify({
          title,
          ...(author ? { author } : {}),
          copies: Number(copies) || 1,
        }),
      }),
    onSuccess: () => {
      setTitle('');
      setAuthor('');
      setCopies('1');
      refresh();
    },
  });

  const removeBook = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/operations/library/books/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  const issue = useMutation({
    mutationFn: () =>
      apiFetch('/api/operations/library/loans', {
        method: 'POST',
        body: JSON.stringify({ bookId, studentId, dueAt }),
      }),
    onSuccess: () => {
      setBookId('');
      setStudentId('');
      setDueAt('');
      refresh();
    },
  });

  const returnLoan = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/operations/library/loans/${id}/return`, {
        method: 'PATCH',
        body: JSON.stringify({}),
      }),
    onSuccess: refresh,
  });

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Books</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              addBook.mutate();
            }}
          >
            <Input
              aria-label="Book title"
              placeholder="Title"
              className="min-w-40 flex-1"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
            />
            <Input
              aria-label="Book author"
              placeholder="Author"
              className="w-40"
              value={author}
              onChange={(event) => setAuthor(event.target.value)}
            />
            <Input
              aria-label="Book copies"
              type="number"
              min={1}
              className="w-24"
              value={copies}
              onChange={(event) => setCopies(event.target.value)}
            />
            <Button type="submit" disabled={addBook.isPending}>
              <Plus className="size-4" aria-hidden="true" />
              Add book
            </Button>
          </form>
          {addBook.error ? (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(addBook.error)}
            </p>
          ) : null}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead>Author</TableHead>
                <TableHead>Copies</TableHead>
                <TableHead>On loan</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(books.data ?? []).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    No books yet
                  </TableCell>
                </TableRow>
              ) : (
                books.data?.map((book) => (
                  <TableRow key={book.id}>
                    <TableCell className="font-medium">{book.title}</TableCell>
                    <TableCell>{book.author ?? '-'}</TableCell>
                    <TableCell>{book.copies}</TableCell>
                    <TableCell>{book.onLoan}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete ${book.title}`}
                        onClick={() => removeBook.mutate(book.id)}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Loans</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              issue.mutate();
            }}
          >
            <select
              aria-label="Book to lend"
              className="h-11 min-w-40 rounded-md border border-border bg-card px-3 text-sm"
              value={bookId}
              onChange={(event) => setBookId(event.target.value)}
              required
            >
              <option value="">Book</option>
              {(books.data ?? []).map((book) => (
                <option key={book.id} value={book.id} disabled={book.onLoan >= book.copies}>
                  {book.title} ({book.copies - book.onLoan} free)
                </option>
              ))}
            </select>
            <select
              aria-label="Student borrowing"
              className="h-11 min-w-40 rounded-md border border-border bg-card px-3 text-sm"
              value={studentId}
              onChange={(event) => setStudentId(event.target.value)}
              required
            >
              <option value="">Student</option>
              {(students.data?.rows ?? []).map((student) => (
                <option key={student.id} value={student.id}>
                  {student.name} {student.regNumber ? `(${student.regNumber})` : ''}
                </option>
              ))}
            </select>
            <Input
              aria-label="Due date"
              type="date"
              className="w-44"
              value={dueAt}
              onChange={(event) => setDueAt(event.target.value)}
              required
            />
            <Button type="submit" disabled={issue.isPending}>
              <Plus className="size-4" aria-hidden="true" />
              Issue book
            </Button>
          </form>
          {issue.error ? (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(issue.error)}
            </p>
          ) : null}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Book</TableHead>
                <TableHead>Student</TableHead>
                <TableHead>Borrowed</TableHead>
                <TableHead>Due</TableHead>
                <TableHead>Returned</TableHead>
                <TableHead>Fine</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(loans.data ?? []).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground">
                    No loans yet
                  </TableCell>
                </TableRow>
              ) : (
                loans.data?.map((loan) => (
                  <TableRow key={loan.id}>
                    <TableCell className="font-medium">{loan.bookTitle}</TableCell>
                    <TableCell>
                      {loan.studentName}
                      {loan.regNumber ? (
                        <span className="block font-mono text-xs text-muted-foreground">
                          {loan.regNumber}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell>{day(loan.borrowedAt)}</TableCell>
                    <TableCell>{day(loan.dueAt)}</TableCell>
                    <TableCell>{loan.returnedAt ? day(loan.returnedAt) : 'Out'}</TableCell>
                    <TableCell>
                      {loan.returnedAt
                        ? naira(loan.fineKobo)
                        : loan.overdueDays > 0
                          ? `${naira(loan.estimatedFineKobo)} (${loan.overdueDays}d)`
                          : '-'}
                    </TableCell>
                    <TableCell className="text-right">
                      {!loan.returnedAt ? (
                        <Button
                          variant="secondary"
                          onClick={() => returnLoan.mutate(loan.id)}
                          disabled={returnLoan.isPending}
                        >
                          Return
                        </Button>
                      ) : null}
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

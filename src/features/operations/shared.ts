import { useQuery } from '@tanstack/react-query';
import { ApiError, apiFetch } from '../../lib/api';

export type StudentOption = { id: string; name: string; regNumber: string | null };

export function useStudentOptions() {
  return useQuery({
    queryKey: ['student-options'],
    queryFn: () => apiFetch<{ rows: StudentOption[] }>('/api/students?pageSize=50'),
  });
}

export const naira = (kobo: number) =>
  `₦${(kobo / 100).toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;

export const day = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString('en-NG', { dateStyle: 'medium' }) : '-';

export const todayInput = () => new Date().toISOString().slice(0, 10);

export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : error ? 'Something went wrong' : null;

export { ApiError, apiFetch };

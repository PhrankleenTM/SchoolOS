import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';

export type SetupStatus = {
  needsSetup: boolean;
  mode: 'saas' | 'single';
};

export function useSetupStatus() {
  return useQuery({
    queryKey: ['setup-status'],
    queryFn: () => apiFetch<SetupStatus>('/api/setup/status'),
    staleTime: 60_000,
  });
}

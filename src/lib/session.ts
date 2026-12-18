import { useQuery } from '@tanstack/react-query';
import { apiFetch } from './api';
import { ROLE_GROUPS } from './roles';

export type SessionUser = {
  id: string;
  name: string;
  email?: string | null;
  role?: string | null;
  regNumber?: string | null;
  mustChangePassword?: boolean;
};

export type SessionData = {
  user: SessionUser;
  session: { id: string; expiresAt: string };
};

export type PublicConfig = {
  mode: 'saas' | 'single';
  appName: string;
  school: { id: string; name: string; slug: string; logoUrl: string | null } | null;
  features?: Record<string, boolean>;
  sso?: { google: boolean; microsoft: boolean };
};

export const STAFF_ROLES = ROLE_GROUPS.all;

export function useSession() {
  return useQuery({
    queryKey: ['session'],
    queryFn: () => apiFetch<SessionData | null>('/api/auth/get-session'),
    retry: false,
    staleTime: 30_000,
  });
}

export function useConfig() {
  return useQuery({
    queryKey: ['config'],
    queryFn: () => apiFetch<PublicConfig>('/api/config'),
    staleTime: 5 * 60_000,
  });
}

export function homeForRole(role?: string | null): string {
  if (role === 'student' || role === 'parent') {
    return '/portal';
  }
  return '/admin';
}

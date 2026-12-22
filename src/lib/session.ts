import { useQuery } from '@tanstack/react-query';
import { apiFetch } from './api';
import { ROLE_GROUPS } from './roles';

export type SessionUser = {
  id: string;
  name: string;
  email?: string | null;
  role?: string | null;
  /** Every role on the account; falls back to `role` when absent. */
  roles?: string[] | null;
  regNumber?: string | null;
  mustChangePassword?: boolean;
  twoFactorEnabled?: boolean;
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

/** The account's roles, de-duplicated, falling back to the primary role. */
export function effectiveRoles(user?: SessionUser | null): string[] {
  if (!user) return [];
  const list = user.roles?.length ? user.roles : [user.role];
  return [...new Set(list.filter((role): role is string => Boolean(role)))];
}

/** True when the account holds any of the allowed roles. */
export function hasAnyRole(
  user: SessionUser | null | undefined,
  allowed: string[],
): boolean {
  return effectiveRoles(user).some((role) => allowed.includes(role));
}

export function useSession() {
  return useQuery({
    queryKey: ['session'],
    queryFn: () => apiFetch<SessionData | null>('/api/me/session'),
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

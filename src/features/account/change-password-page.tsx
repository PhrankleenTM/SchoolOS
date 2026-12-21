import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader } from '../../components/ui/card';
import { PasswordInput } from '../../components/ui/password-input';
import { ApiError, apiFetch } from '../../lib/api';
import { homeForRole, useSession } from '../../lib/session';

type SessionRow = {
  id: string;
  createdAt: string;
  expiresAt: string;
  ipAddress: string | null;
  userAgent: string | null;
  current: boolean;
};

function deviceLabel(userAgent?: string | null) {
  if (!userAgent) return 'Unknown device';
  const browser = /Edg/.test(userAgent)
    ? 'Edge'
    : /Chrome/.test(userAgent)
      ? 'Chrome'
      : /Firefox/.test(userAgent)
        ? 'Firefox'
        : /Safari/.test(userAgent)
          ? 'Safari'
          : 'Browser';
  const os = /Windows/.test(userAgent)
    ? 'Windows'
    : /Android/.test(userAgent)
      ? 'Android'
      : /iPhone|iPad/.test(userAgent)
        ? 'iOS'
        : /Mac/.test(userAgent)
          ? 'macOS'
          : /Linux/.test(userAgent)
            ? 'Linux'
            : '';
  return [browser, os].filter(Boolean).join(' on ');
}

export function ChangePasswordPage() {
  const { data: session } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);

  const requiresCurrent = Boolean(session && !session.user.mustChangePassword);

  const sessions = useQuery({
    queryKey: ['my-sessions'],
    queryFn: () =>
      apiFetch<SessionRow[]>('/api/account/sessions'),
  });
  const revoke = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/account/sessions/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['my-sessions'] }),
  });

  const change = useMutation({
    mutationFn: () =>
      apiFetch('/api/account/change-password', {
        method: 'POST',
        body: JSON.stringify({
          newPassword,
          ...(requiresCurrent ? { currentPassword } : {}),
        }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['session'] });
      navigate(homeForRole(session?.user.role), { replace: true });
    },
    onError: (cause) =>
      setError(cause instanceof ApiError ? cause.message : 'Could not change the password'),
  });

  const mismatch = confirm.length > 0 && confirm !== newPassword;
  const valid =
    newPassword.length >= 8 &&
    !mismatch &&
    (!requiresCurrent || currentPassword.length > 0);

  return (
    <main className="grid min-h-screen place-items-center bg-background px-4 py-10">
      <div className="animate-rise w-full max-w-md">
        <Card>
          <CardHeader>
            <h1 className="flex items-center gap-2 font-heading text-lg font-semibold">
              <KeyRound className="size-5" aria-hidden="true" />
              Change password
            </h1>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {session?.user.mustChangePassword ? (
              <p className="rounded-md bg-muted px-3 py-2 text-sm">
                You are using a temporary password. Choose a new one to continue.
              </p>
            ) : null}

            <form
              className="flex flex-col gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                setError(null);
                change.mutate();
              }}
            >
              {requiresCurrent ? (
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium" htmlFor="current-password">
                    Current password
                  </label>
                  <PasswordInput
                    id="current-password"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    required
                  />
                </div>
              ) : null}

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium" htmlFor="new-password">
                  Enter new password
                </label>
                <PasswordInput
                  id="new-password"
                  autoComplete="new-password"
                  minLength={8}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  aria-describedby="new-password-help"
                  required
                />
                <p id="new-password-help" className="text-xs text-muted-foreground">
                  At least 8 characters.
                </p>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium" htmlFor="confirm-password">
                  Confirm password
                </label>
                <PasswordInput
                  id="confirm-password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  aria-invalid={mismatch}
                  aria-describedby={mismatch ? 'confirm-error' : undefined}
                  required
                />
                {mismatch ? (
                  <p id="confirm-error" role="alert" className="text-sm text-destructive">
                    The passwords do not match.
                  </p>
                ) : null}
              </div>

              {error ? (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}

              <Button type="submit" loading={change.isPending} disabled={!valid}>
                Update password
              </Button>

              <Link
                to={homeForRole(session?.user.role)}
                className="text-center text-sm text-muted-foreground underline"
              >
                Back
              </Link>
            </form>
          </CardContent>
        </Card>

        <Card className="mt-4">
          <CardHeader>
            <h2 className="font-heading text-lg font-semibold">Active sessions</h2>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            {(sessions.data ?? []).length === 0 ? (
              <p className="text-muted-foreground">No other sessions.</p>
            ) : (
              (sessions.data ?? []).map((row) => (
                <div
                  key={row.id}
                  className="flex items-start justify-between gap-2 rounded-md border border-border p-3"
                >
                  <div className="min-w-0">
                    <p className="font-medium">
                      {deviceLabel(row.userAgent)}
                      {row.current ? (
                        <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                          This device
                        </span>
                      ) : null}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {row.ipAddress ?? 'Unknown IP'} · started{' '}
                      {new Date(row.createdAt).toLocaleString('en-NG', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </p>
                  </div>
                  {row.current ? null : (
                    <Button
                      variant="secondary"
                      className="h-9 px-3 text-xs"
                      onClick={() => revoke.mutate(row.id)}
                      loading={revoke.isPending}
                    >
                      Sign out
                    </Button>
                  )}
                </div>
              ))
            )}
            {revoke.error ? (
              <p role="alert" className="text-sm text-destructive">
                {revoke.error instanceof ApiError
                  ? revoke.error.message
                  : 'Could not sign out that session'}
              </p>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/button';
import { BrandLogo } from '../../components/brand';
import { Input } from '../../components/ui/input';
import { PasswordInput } from '../../components/ui/password-input';
import { ApiError, apiFetch } from '../../lib/api';
import { LanguageSelect, useLanguage } from '../../lib/i18n';
import { homeForRole, useConfig, useSession } from '../../lib/session';

type LoginResponse = {
  user: { id: string; role?: string | null; mustChangePassword?: boolean };
};

export function LoginPage() {
  const { data: session, isLoading } = useSession();
  const { data: config } = useConfig();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ssoError, setSsoError] = useState<string | null>(null);
  const [ssoPending, setSsoPending] = useState<string | null>(null);

  const startSso = async (provider: 'google' | 'microsoft') => {
    setSsoError(null);
    setSsoPending(provider);
    try {
      const data = await apiFetch<{ url: string }>('/api/auth/sign-in/social', {
        method: 'POST',
        body: JSON.stringify({
          provider,
          callbackURL: `${window.location.origin}/`,
        }),
      });
      window.location.href = data.url;
    } catch (cause) {
      setSsoError(cause instanceof ApiError ? cause.message : 'Could not start sign in');
      setSsoPending(null);
    }
  };

  const login = useMutation({
    mutationFn: () =>
      apiFetch<LoginResponse>('/api/account/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      }),
    onSuccess: async (data) => {
      await queryClient.invalidateQueries({ queryKey: ['session'] });
      navigate(
        data.user.mustChangePassword ? '/account/password' : homeForRole(data.user.role),
        { replace: true },
      );
    },
    onError: (cause) => {
      setError(cause instanceof ApiError ? cause.message : 'Something went wrong');
    },
  });

  if (!isLoading && session?.user) {
    return <Navigate to={homeForRole(session.user.role)} replace />;
  }

  return (
    <main className="grid min-h-screen place-items-center bg-background px-4 py-10">
      <div className="animate-rise w-full max-w-md rounded-lg border border-border bg-card p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex items-start justify-between gap-3">
          <div>
            <h1 className="mb-2">
              <BrandLogo variant="stacked" className="h-20 w-auto" />
            </h1>
            <p className="text-sm text-muted-foreground">
              {config?.school?.name ?? 'Sign in to continue'}
            </p>
          </div>
          <LanguageSelect />
        </div>

        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            setError(null);
            login.mutate();
          }}
        >
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium" htmlFor="identifier">
              {t('login.identifier')}
            </label>
            <Input
              id="identifier"
              autoComplete="username"
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              required
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium" htmlFor="password">
              {t('login.password')}
            </label>
            <PasswordInput
              id="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </div>

          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}

          <Button type="submit" loading={login.isPending} className="w-full">
            {login.isPending ? t('login.signingIn') : t('login.signIn')}
          </Button>
        </form>

        {config?.sso?.google || config?.sso?.microsoft ? (
          <div className="mt-6 flex flex-col gap-2 border-t border-border pt-6">
            <p className="text-center text-sm text-muted-foreground">
              {t('login.continueWith')}
            </p>
            {config.sso?.google ? (
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => startSso('google')}
                loading={ssoPending === 'google'}
              >
                Continue with Google
              </Button>
            ) : null}
            {config.sso?.microsoft ? (
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => startSso('microsoft')}
                loading={ssoPending === 'microsoft'}
              >
                Continue with Microsoft
              </Button>
            ) : null}
            {ssoError ? (
              <p role="alert" className="text-sm text-destructive">
                {ssoError}
              </p>
            ) : null}
          </div>
        ) : null}

        <p className="mt-6 text-center text-sm text-muted-foreground">
          {t('login.newStudent')}{' '}
          <Link to="/apply" className="text-primary underline">
            {t('login.apply')}
          </Link>
        </p>
      </div>
    </main>
  );
}

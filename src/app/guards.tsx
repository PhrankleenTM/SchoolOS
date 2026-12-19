import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { homeForRole, hasAnyRole, useSession } from '../lib/session';

export function LoadingScreen() {
  return (
    <div
      className="grid min-h-screen place-items-center bg-background text-sm text-muted-foreground"
      role="status"
    >
      Loading...
    </div>
  );
}

export function RequireAuth({
  children,
  roles,
}: {
  children: ReactNode;
  roles?: string[];
}) {
  const { data, isLoading } = useSession();
  const location = useLocation();

  if (isLoading) {
    return <LoadingScreen />;
  }

  if (!data?.user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (roles && !hasAnyRole(data.user, roles)) {
    return <Navigate to={homeForRole(data.user.role)} replace />;
  }

  return <>{children}</>;
}

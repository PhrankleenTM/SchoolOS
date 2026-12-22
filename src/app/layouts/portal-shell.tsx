import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Bus,
  CalendarCheck,
  CalendarClock,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileText,
  Home,
  HeartPulse,
  KeyRound,
  LogOut,
  Receipt,
} from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/button';
import { AppHeaderLogo } from '../../components/brand';
import { apiFetch } from '../../lib/api';
import { cn } from '../../lib/cn';
import { childClass, type PortalChild, type PortalContext } from '../../lib/portal';
import { LanguageSelect, useLanguage, type MessageKey } from '../../lib/i18n';
import { useConfig, useSession } from '../../lib/session';

const navItems: {
  to: string;
  label: MessageKey;
  icon: typeof Home;
  end?: boolean;
  feature?: string;
}[] = [
  { to: '/portal', label: 'nav.home', icon: Home, end: true },
  { to: '/portal/assignments', label: 'nav.work', icon: ClipboardList, feature: 'assignments' },
  { to: '/portal/attendance', label: 'nav.attendance', icon: CalendarCheck },
  { to: '/portal/timetable', label: 'nav.timetable', icon: Clock },
  { to: '/portal/results', label: 'nav.results', icon: FileText },
  { to: '/portal/fees', label: 'nav.fees', icon: Receipt, feature: 'fees' },
  { to: '/portal/services', label: 'nav.services', icon: Bus },
  { to: '/portal/wellbeing', label: 'nav.wellbeing', icon: HeartPulse },
  { to: '/portal/consent', label: 'nav.forms', icon: ClipboardCheck },
  { to: '/portal/surveys', label: 'nav.surveys', icon: ClipboardList },
  { to: '/portal/conferences', label: 'nav.conferences', icon: CalendarClock },
  { to: '/portal/materials', label: 'nav.materials', icon: BookOpen },
];

export function PortalShell() {
  const { data: config } = useConfig();
  const { data: session } = useSession();
  const { t } = useLanguage();
  const [selectedId, setSelectedId] = useState(() => {
    try {
      return window.localStorage.getItem('portal-child') ?? '';
    } catch {
      return '';
    }
  });
  const [signingOut, setSigningOut] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const setChild = (id: string) => {
    setSelectedId(id);
    try {
      window.localStorage.setItem('portal-child', id);
    } catch {
      // Storage can be blocked; the selection still works for this visit.
    }
  };

  const childrenQuery = useQuery({
    queryKey: ['portal-children'],
    queryFn: () => apiFetch<{ children: PortalChild[] }>('/api/me/children'),
    retry: false,
  });
  const children = childrenQuery.data?.children ?? [];
  const storedId = children.some((child) => child.studentId === selectedId)
    ? selectedId
    : '';
  const studentId = storedId || children[0]?.studentId || '';
  const activeChild = children.find((child) => child.studentId === studentId);
  const isParent = session?.user.role === 'parent';

  const context: PortalContext = {
    studentId,
    children,
    setStudentId: setChild,
    activeChild,
  };

  async function signOut() {
    setSigningOut(true);
    try {
      await fetch('/api/auth/sign-out', { method: 'POST', credentials: 'include' });
      await queryClient.invalidateQueries({ queryKey: ['session'] });
      navigate('/login', { replace: true });
    } finally {
      setSigningOut(false);
    }
  }

  const visibleNav = navItems.filter(
    (item) => !item.feature || config?.features?.[item.feature] !== false,
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-on-primary"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-20 border-b border-border bg-card">
        <div
          className="h-1 bg-gradient-to-r from-primary via-secondary to-accent"
          aria-hidden="true"
        />
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-2">
          <div className="min-w-0">
            <AppHeaderLogo className="h-6 w-auto" />
            <p className="font-heading text-lg font-semibold">
              {isParent ? t('portal.parent') : t('portal.student')}
            </p>
          </div>

          <div className="ml-auto flex items-center gap-1">
            <LanguageSelect />
            <Button variant="ghost" onClick={() => navigate('/account/password')}>
              <KeyRound className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">Change password</span>
            </Button>
            <Button variant="ghost" onClick={signOut} loading={signingOut}>
              {!signingOut ? <LogOut className="size-4" aria-hidden="true" /> : null}
              <span className="hidden sm:inline">
                {signingOut ? 'Signing out...' : 'Sign out'}
              </span>
            </Button>
          </div>
        </div>

        {children.length > 1 ? (
          <div className="mx-auto max-w-3xl px-4 pb-2">
            <label className="sr-only" htmlFor="portal-child">
              Select child
            </label>
            <select
              id="portal-child"
              className="h-11 w-full rounded-md border border-border bg-card px-3 text-sm"
              value={studentId}
              onChange={(event) => setChild(event.target.value)}
            >
              {children.map((child) => (
                <option key={child.studentId} value={child.studentId}>
                  {child.name} · {childClass(child)}
                </option>
              ))}
            </select>
          </div>
        ) : activeChild ? (
          <p className="mx-auto max-w-3xl truncate px-4 pb-2 text-xs text-muted-foreground">
            {activeChild.name} · {childClass(activeChild)}
          </p>
        ) : null}

        <nav aria-label="Portal navigation" className="border-t border-border/60">
          <ul className="mx-auto flex max-w-3xl flex-wrap items-center gap-1 px-3 py-1.5">
            {visibleNav.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-9 items-center whitespace-nowrap rounded-md px-3 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-primary text-on-primary'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                    )
                  }
                >
                  {t(item.label)}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <main id="main-content" className="mx-auto max-w-3xl p-4 sm:p-6">
        {childrenQuery.isSuccess && children.length === 0 ? (
          <p className="mb-4 rounded-md border border-border bg-muted px-4 py-3 text-sm">
            No student is linked to this account yet. Ask the school office to link your
            guardian record to your child.
          </p>
        ) : null}
        <div key={location.pathname} className="animate-page">
          <Outlet context={context} />
        </div>
      </main>
    </div>
  );
}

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
  HeartPulse,
  Home,
  KeyRound,
  LogOut,
  MessageSquare,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AppHeaderLogo } from '../../components/brand';
import { Button } from '../../components/ui/button';
import { apiFetch } from '../../lib/api';
import { cn } from '../../lib/cn';
import { LanguageSelect, useLanguage, type MessageKey } from '../../lib/i18n';
import { childClass, type PortalChild, type PortalContext } from '../../lib/portal';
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
  { to: '/portal/discussions', label: 'nav.discussions', icon: MessageSquare },
  { to: '/portal/quizzes', label: 'nav.quizzes', icon: ClipboardCheck },
];

const STORAGE_KEY = 'portal-sidebar-collapsed';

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
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const rail = collapsed && !mobileOpen;

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
    } catch {
      // Storage can be blocked; the state still holds for this visit.
    }
  };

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
    <div className="flex min-h-screen bg-background text-foreground print:block">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-on-primary print:hidden"
      >
        Skip to content
      </a>

      {mobileOpen ? (
        <button
          type="button"
          aria-label="Close menu"
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      ) : null}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-border bg-card transition-[width,transform] duration-200 print:hidden',
          'md:sticky md:top-0 md:h-screen md:translate-x-0',
          collapsed ? 'md:w-16' : 'md:w-64',
          mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0',
        )}
      >
        <div className="flex h-14 items-center gap-2 border-b border-border px-3">
          <NavLink to="/portal" className="min-w-0" aria-label="SchoolOS home">
            {rail ? (
              <img
                src="/brand/logo/schoolos-symbol-light.svg"
                alt="SchoolOS"
                className="size-8"
              />
            ) : (
              <AppHeaderLogo className="h-7 w-auto" />
            )}
          </NavLink>
          <button
            type="button"
            className="ml-auto hidden size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:grid"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={toggleCollapsed}
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="size-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            className="ml-auto grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground md:hidden"
            aria-label="Close menu"
            onClick={() => setMobileOpen(false)}
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {!rail ? (
          <div className="border-b border-border px-3 py-3">
            <p className="font-heading text-base font-semibold">
              {isParent ? t('portal.parent') : t('portal.student')}
            </p>
            {children.length > 1 ? (
              <>
                <label className="sr-only" htmlFor="portal-child">
                  Select child
                </label>
                <select
                  id="portal-child"
                  className="mt-2 h-10 w-full rounded-md border border-border bg-card px-2 text-sm"
                  value={studentId}
                  onChange={(event) => setChild(event.target.value)}
                >
                  {children.map((child) => (
                    <option key={child.studentId} value={child.studentId}>
                      {child.name} · {childClass(child)}
                    </option>
                  ))}
                </select>
              </>
            ) : activeChild ? (
              <p className="mt-1 truncate text-xs text-muted-foreground">
                {activeChild.name} · {childClass(activeChild)}
              </p>
            ) : null}
          </div>
        ) : null}

        <nav aria-label="Portal navigation" className="flex-1 overflow-y-auto px-2 py-3">
          <ul className="flex flex-col gap-0.5">
            {visibleNav.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  title={rail ? t(item.label) : undefined}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-9 items-center gap-2 rounded-md px-3 text-sm font-medium transition-colors',
                      rail && 'justify-center px-0',
                      isActive
                        ? 'bg-primary text-on-primary'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                    )
                  }
                >
                  <item.icon className="size-4 shrink-0" aria-hidden="true" />
                  {!rail ? <span className="truncate">{t(item.label)}</span> : null}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex flex-col gap-2 border-t border-border p-2">
          {!rail ? <LanguageSelect /> : null}
          <div className={cn('flex gap-1', rail ? 'flex-col' : 'flex-wrap')}>
            <Button
              variant="ghost"
              size={rail ? 'icon' : 'md'}
              aria-label="Change password"
              title="Change password"
              onClick={() => navigate('/account/password')}
            >
              <KeyRound className="size-4" aria-hidden="true" />
              {!rail ? 'Change password' : null}
            </Button>
            <Button
              variant="ghost"
              size={rail ? 'icon' : 'md'}
              aria-label="Sign out"
              title="Sign out"
              onClick={signOut}
              loading={signingOut}
            >
              {!signingOut ? <LogOut className="size-4" aria-hidden="true" /> : null}
              {!rail ? (signingOut ? 'Signing out...' : 'Sign out') : null}
            </Button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-border bg-card px-3 md:hidden print:hidden">
          <button
            type="button"
            className="grid size-9 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Open menu"
            onClick={() => setMobileOpen(true)}
          >
            <PanelLeft className="size-5" aria-hidden="true" />
          </button>
          <AppHeaderLogo className="h-6 w-auto" />
        </header>

        <main id="main-content" className="mx-auto w-full max-w-3xl flex-1 p-4 sm:p-6 print:p-0">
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
    </div>
  );
}

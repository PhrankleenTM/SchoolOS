import { useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  BookOpen,
  Boxes,
  Building2,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  Download,
  FileText,
  GraduationCap,
  KeyRound,
  Landmark,
  LayoutDashboard,
  Layers,
  LogOut,
  Megaphone,
  MessageSquare,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Scale,
  ScrollText,
  Settings,
  Star,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AppHeaderLogo } from '../../components/brand';
import { Button } from '../../components/ui/button';
import { cn } from '../../lib/cn';
import { LanguageSelect } from '../../lib/i18n';
import { ROLE_GROUPS, roleLabel } from '../../lib/roles';
import { effectiveRoles, hasAnyRole, useConfig, useSession } from '../../lib/session';

type NavItem = {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
  roles?: string[];
  saasOnly?: boolean;
  feature?: string;
};

type NavGroup = { label: string; items: NavItem[] };

const menuGroups: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
      {
        to: '/admin/analytics',
        label: 'Analytics',
        icon: Activity,
        roles: ROLE_GROUPS.analytics,
      },
    ],
  },
  {
    label: 'People',
    items: [
      { to: '/admin/students', label: 'Students', icon: Users, roles: ROLE_GROUPS.people },
      {
        to: '/admin/alumni',
        label: 'Alumni',
        icon: GraduationCap,
        roles: ROLE_GROUPS.people,
      },
      {
        to: '/admin/admissions',
        label: 'Admissions',
        icon: UserPlus,
        roles: ROLE_GROUPS.admissions,
      },
      { to: '/admin/staff', label: 'Staff', icon: GraduationCap, roles: ROLE_GROUPS.admin },
      {
        to: '/admin/leave',
        label: 'Staff leave',
        icon: CalendarDays,
        roles: ROLE_GROUPS.people,
      },
      {
        to: '/admin/payroll',
        label: 'Payroll',
        icon: Wallet,
        roles: ROLE_GROUPS.admin,
      },
      {
        to: '/admin/appraisals',
        label: 'Appraisals',
        icon: Star,
        roles: ROLE_GROUPS.admin,
      },
    ],
  },
  {
    label: 'Academics',
    items: [
      {
        to: '/admin/academics',
        label: 'Academics',
        icon: Layers,
        roles: ROLE_GROUPS.academic,
      },
      {
        to: '/admin/attendance',
        label: 'Attendance',
        icon: CalendarCheck,
        roles: ROLE_GROUPS.all,
      },
      {
        to: '/admin/assessments',
        label: 'Assessments',
        icon: ClipboardList,
        roles: ROLE_GROUPS.teaching,
      },
      {
        to: '/admin/assignments',
        label: 'Assignments',
        icon: FileText,
        roles: ROLE_GROUPS.teaching,
        feature: 'assignments',
      },
      {
        to: '/admin/results',
        label: 'Results',
        icon: BookOpen,
        roles: ROLE_GROUPS.teaching,
      },
      {
        to: '/admin/cbt',
        label: 'CBT exams',
        icon: ClipboardList,
        roles: ROLE_GROUPS.teaching,
        feature: 'cbt',
      },
    ],
  },
  {
    label: 'Finance',
    items: [
      {
        to: '/admin/fees',
        label: 'Fees',
        icon: Receipt,
        roles: ROLE_GROUPS.finance,
        feature: 'fees',
      },
      {
        to: '/admin/ledger',
        label: 'Ledger',
        icon: Scale,
        roles: ROLE_GROUPS.finance,
      },
      {
        to: '/admin/bank',
        label: 'Bank',
        icon: Landmark,
        roles: ROLE_GROUPS.finance,
      },
    ],
  },
  {
    label: 'Operations',
    items: [
      {
        to: '/admin/operations',
        label: 'Operations',
        icon: Boxes,
        roles: [...ROLE_GROUPS.admin, 'librarian'],
        feature: 'operations',
      },
    ],
  },
  {
    label: 'School',
    items: [
      {
        to: '/admin/announcements',
        label: 'Announcements',
        icon: Megaphone,
        roles: ROLE_GROUPS.all,
      },
      {
        to: '/admin/communications',
        label: 'Communications',
        icon: MessageSquare,
        roles: ROLE_GROUPS.teaching,
        feature: 'communications',
      },
      {
        to: '/admin/consent',
        label: 'Consent forms',
        icon: ClipboardCheck,
        roles: ROLE_GROUPS.admin,
      },
      {
        to: '/admin/surveys',
        label: 'Surveys',
        icon: ClipboardList,
        roles: ROLE_GROUPS.admin,
      },
      {
        to: '/admin/conferences',
        label: 'Conferences',
        icon: CalendarClock,
        roles: ROLE_GROUPS.teaching,
      },
      {
        to: '/admin/settings',
        label: 'Settings',
        icon: Settings,
        roles: ROLE_GROUPS.admin,
      },
      {
        to: '/admin/audit-log',
        label: 'Audit log',
        icon: ScrollText,
        roles: ROLE_GROUPS.admin,
      },
      {
        to: '/admin/export',
        label: 'Export data',
        icon: Download,
        roles: ROLE_GROUPS.admin,
      },
      {
        to: '/admin/platform',
        label: 'Platform',
        icon: Building2,
        roles: ['super_admin'],
        saasOnly: true,
      },
    ],
  },
];

const STORAGE_KEY = 'staff-sidebar-collapsed';

export function StaffShell() {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [stoppingImpersonation, setStoppingImpersonation] = useState(false);
  const { data: config } = useConfig();
  const { data: session } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const roles = effectiveRoles(session?.user);
  const rail = collapsed && !mobileOpen;
  const showPlatform = config?.mode === 'saas' && hasAnyRole(session?.user, ['super_admin']);
  const impersonatedBy = (
    session?.session as { impersonatedBy?: string | null } | undefined
  )?.impersonatedBy;

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
    } catch {
      // Storage can be blocked; the state still holds for this visit.
    }
  };

  const groups = menuGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          (!item.roles || item.roles.some((allowed) => roles.includes(allowed))) &&
          (!item.saasOnly || showPlatform) &&
          (!item.feature || config?.features?.[item.feature] !== false),
      ),
    }))
    .filter((group) => group.items.length > 0);

  async function stopImpersonating() {
    setStoppingImpersonation(true);
    try {
      await fetch('/api/auth/admin/stop-impersonating', {
        method: 'POST',
        credentials: 'include',
      });
      await queryClient.invalidateQueries({ queryKey: ['session'] });
      navigate('/admin/platform', { replace: true });
    } finally {
      setStoppingImpersonation(false);
    }
  }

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

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'flex min-h-9 items-center gap-2 rounded-md px-3 text-sm font-medium transition-colors',
      rail && 'justify-center px-0',
      isActive
        ? 'bg-primary text-on-primary'
        : 'text-muted-foreground hover:bg-muted hover:text-foreground',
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
          <NavLink to="/admin" className="min-w-0" aria-label="SchoolOS home">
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

        <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-2 py-3">
          {groups.map((group) => (
            <div key={group.label} className="mb-4">
              {!rail ? (
                <p className="px-3 pb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {group.label}
                </p>
              ) : null}
              <ul className="flex flex-col gap-0.5">
                {group.items.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      title={rail ? item.label : undefined}
                      onClick={() => setMobileOpen(false)}
                      className={linkClass}
                    >
                      <item.icon className="size-4 shrink-0" aria-hidden="true" />
                      {!rail ? <span className="truncate">{item.label}</span> : null}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="flex flex-col gap-2 border-t border-border p-2">
          {!rail ? (
            <div className="px-2">
              <p className="truncate text-sm font-medium">{session?.user.name}</p>
              <p className="truncate text-xs text-muted-foreground">
                {roles.map((value) => roleLabel(value)).join(' · ')}
              </p>
            </div>
          ) : null}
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

        {impersonatedBy ? (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-accent px-4 py-2 text-sm text-on-accent print:hidden">
            <span>
              You are impersonating <strong>{session?.user.name}</strong>.
            </span>
            <Button variant="ghost" onClick={stopImpersonating} loading={stoppingImpersonation}>
              Stop impersonating
            </Button>
          </div>
        ) : null}

        <main id="main-content" className="flex-1 p-4 sm:p-6 print:p-0">
          <div key={location.pathname} className="animate-page">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

import { useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  BookOpen,
  Boxes,
  Building2,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Download,
  FileText,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  Layers,
  Landmark,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Receipt,
  Scale,
  ScrollText,
  Settings,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/button';
import { AppHeaderLogo } from '../../components/brand';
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

export function StaffShell() {
  const [open, setOpen] = useState(false);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [stoppingImpersonation, setStoppingImpersonation] = useState(false);
  const { data: config } = useConfig();
  const { data: session } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const showPlatform = config?.mode === 'saas' && hasAnyRole(session?.user, ['super_admin']);
  const impersonatedBy = (
    session?.session as { impersonatedBy?: string | null } | undefined
  )?.impersonatedBy;
  const roles = effectiveRoles(session?.user);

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

  const primaryItems = groups.find((group) => group.label === 'Overview')?.items ?? [];
  const dropdownGroups = groups.filter((group) => group.label !== 'Overview');

  useEffect(() => {
    if (!openGroup) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest('[data-nav-menu]')) setOpenGroup(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenGroup(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [openGroup]);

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
      'flex min-h-9 items-center gap-2 whitespace-nowrap rounded-md px-3 text-sm font-medium transition-colors',
      isActive
        ? 'bg-primary text-on-primary'
        : 'text-muted-foreground hover:bg-muted hover:text-foreground',
    );

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground print:block">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-on-primary print:hidden"
      >
        Skip to content
      </a>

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

      <header className="sticky top-0 z-30 border-b border-border bg-card print:hidden">
        <div
          className="h-1 bg-gradient-to-r from-primary via-secondary to-accent"
          aria-hidden="true"
        />
        <div className="flex items-center gap-3 px-4 py-2">
          <div className="min-w-0">
            <AppHeaderLogo className="h-7 w-auto" />
            <p className="truncate text-xs text-muted-foreground">
              {session?.user.name} · {roles.map((value) => roleLabel(value)).join(' · ')}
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
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-label={open ? 'Close menu' : 'Open menu'}
              onClick={() => setOpen((value) => !value)}
            >
              {open ? <X className="size-5" /> : <Menu className="size-5" />}
            </Button>
          </div>
        </div>

        <nav
          aria-label="Main navigation"
          className="hidden border-t border-border/60 md:block"
        >
          <ul className="flex flex-wrap items-center gap-1 px-3 py-1.5">
            {primaryItems.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} end={item.end} className={linkClass}>
                  {item.label}
                </NavLink>
              </li>
            ))}

            {dropdownGroups.map((group) => {
              const only = group.items[0];
              if (group.items.length === 1 && only) {
                return (
                  <li key={group.label}>
                    <NavLink to={only.to} end={only.end} className={linkClass}>
                      {only.label}
                    </NavLink>
                  </li>
                );
              }

              const isOpen = openGroup === group.label;
              return (
                <li key={group.label} className="relative" data-nav-menu>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-haspopup="menu"
                    onClick={() => setOpenGroup(isOpen ? null : group.label)}
                    className="flex min-h-9 items-center gap-1 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    {group.label}
                    <ChevronDown
                      className={cn(
                        'size-4 transition-transform duration-150',
                        isOpen && 'rotate-180',
                      )}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen ? (
                    <ul
                      role="menu"
                      aria-label={group.label}
                      className="animate-pop absolute left-0 top-full z-40 mt-1 min-w-52 rounded-md border border-border bg-card p-1 shadow-lg"
                    >
                      {group.items.map((item) => (
                        <li key={item.to}>
                          <NavLink
                            role="menuitem"
                            to={item.to}
                            end={item.end}
                            onClick={() => setOpenGroup(null)}
                            className={({ isActive }) =>
                              cn(
                                'flex min-h-9 items-center gap-2 rounded px-3 text-sm font-medium transition-colors',
                                isActive
                                  ? 'bg-primary text-on-primary'
                                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                              )
                            }
                          >
                            <item.icon className="size-4" aria-hidden="true" />
                            {item.label}
                          </NavLink>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </nav>

        {open ? (
          <nav aria-label="Mobile navigation" className="border-t border-border md:hidden">
            <div className="flex max-h-[70vh] flex-col gap-3 overflow-y-auto p-3">
              {groups.map((group) => (
                <div key={group.label}>
                  <p className="px-3 pb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {group.label}
                  </p>
                  <ul className="flex flex-col gap-1">
                    {group.items.map((item) => (
                      <li key={item.to}>
                        <NavLink
                          to={item.to}
                          end={item.end}
                          onClick={() => setOpen(false)}
                          className={({ isActive }) =>
                            cn(
                              'flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors',
                              isActive
                                ? 'bg-primary text-on-primary'
                                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                            )
                          }
                        >
                          <item.icon className="size-5" aria-hidden="true" />
                          {item.label}
                        </NavLink>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </nav>
        ) : null}
      </header>

      <main id="main-content" className="flex-1 p-4 sm:p-6 print:p-0">
        <div key={location.pathname} className="animate-page">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

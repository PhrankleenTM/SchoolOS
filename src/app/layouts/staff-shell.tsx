import { useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  BookOpen,
  Boxes,
  Building2,
  CalendarCheck,
  ClipboardList,
  FileText,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  Layers,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Receipt,
  Settings,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/button';
import { cn } from '../../lib/cn';
import { ROLE_GROUPS, roleLabel } from '../../lib/roles';
import { useConfig, useSession } from '../../lib/session';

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
        roles: ROLE_GROUPS.admin,
      },
    ],
  },
  {
    label: 'People',
    items: [
      {
        to: '/admin/students',
        label: 'Students',
        icon: Users,
        roles: ROLE_GROUPS.people,
      },
      {
        to: '/admin/admissions',
        label: 'Admissions',
        icon: UserPlus,
        roles: ROLE_GROUPS.people,
      },
      {
        to: '/admin/staff',
        label: 'Staff',
        icon: GraduationCap,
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
        to: '/admin/settings',
        label: 'Settings',
        icon: Settings,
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
  const [signingOut, setSigningOut] = useState(false);
  const [stoppingImpersonation, setStoppingImpersonation] = useState(false);
  const { data: config } = useConfig();
  const { data: session } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const showPlatform = config?.mode === 'saas' && session?.user.role === 'super_admin';
  const impersonatedBy = (
    session?.session as { impersonatedBy?: string | null } | undefined
  )?.impersonatedBy;
  const role = session?.user.role ?? '';
  const groups = menuGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          (!item.roles || item.roles.includes(role)) &&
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

  return (
    <div className="min-h-screen bg-background text-foreground md:grid md:grid-cols-[16rem_1fr] print:block">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-on-primary print:hidden"
      >
        Skip to content
      </a>
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-border bg-card transition-transform duration-200 md:static md:translate-x-0 print:hidden',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
        aria-label="Main navigation"
      >
        <div
          className="h-1 w-full bg-gradient-to-r from-primary via-secondary to-accent"
          aria-hidden="true"
        />
        <div className="flex h-14 items-center justify-between border-b border-border px-4">
          <span className="font-heading text-lg font-semibold">
            {config?.appName ?? 'SchoolOS'}
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
          >
            <X className="size-5" />
          </Button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3">
          {groups.map((group) => (
            <div key={group.label} className="mb-3">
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
        </nav>

        <div className="border-t border-border p-3">
          <p className="truncate px-1 text-sm font-medium">{session?.user.name}</p>
          <p className="truncate px-1 pb-2 text-xs text-muted-foreground">
            {roleLabel(role)}
          </p>
          <Button
            variant="ghost"
            className="w-full justify-start"
            onClick={() => navigate('/account/password')}
          >
            <KeyRound className="size-5" aria-hidden="true" />
            Change password
          </Button>
          <Button
            variant="ghost"
            className="w-full justify-start"
            onClick={signOut}
            loading={signingOut}
          >
            {!signingOut ? <LogOut className="size-5" aria-hidden="true" /> : null}
            {signingOut ? 'Signing out...' : 'Sign out'}
          </Button>
        </div>
      </aside>

      {open ? (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-black/40 md:hidden print:hidden"
          aria-label="Close menu"
          onClick={() => setOpen(false)}
        />
      ) : null}

      <div className="flex min-w-0 flex-col">
        {impersonatedBy ? (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-accent px-4 py-2 text-sm text-on-accent print:hidden">
            <span>
              You are impersonating <strong>{session?.user.name}</strong>.
            </span>
            <Button
              variant="ghost"
              onClick={stopImpersonating}
              loading={stoppingImpersonation}
            >
              {stoppingImpersonation ? 'Stopping...' : 'Stop impersonating'}
            </Button>
          </div>
        ) : null}
        <header className="flex h-14 items-center gap-3 border-b border-border bg-card px-4 md:hidden print:hidden">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Open menu"
            onClick={() => setOpen(true)}
          >
            <Menu className="size-5" />
          </Button>
          <span className="font-heading font-semibold">{config?.appName ?? 'SchoolOS'}</span>
        </header>

        <main id="main-content" className="flex-1 p-4 sm:p-6 print:p-0">
          <div key={location.pathname} className="animate-page">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

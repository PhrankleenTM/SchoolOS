import { useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Building2,
  CalendarCheck,
  ClipboardList,
  GraduationCap,
  LayoutDashboard,
  Layers,
  LogOut,
  Megaphone,
  Menu,
  Receipt,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/button';
import { cn } from '../../lib/cn';
import { useConfig, useSession } from '../../lib/session';

type NavItem = {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
  roles?: string[];
};

const navItems: NavItem[] = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  {
    to: '/admin/academics',
    label: 'Academics',
    icon: Layers,
    roles: ['school_admin', 'exam_officer', 'super_admin'],
  },
  { to: '/admin/announcements', label: 'Announcements', icon: Megaphone },
  {
    to: '/admin/students',
    label: 'Students',
    icon: Users,
    roles: ['school_admin', 'exam_officer', 'teacher', 'super_admin'],
  },
  {
    to: '/admin/staff',
    label: 'Staff',
    icon: GraduationCap,
    roles: ['school_admin', 'super_admin'],
  },
  { to: '/admin/attendance', label: 'Attendance', icon: CalendarCheck },
  { to: '/admin/assessments', label: 'Assessments', icon: ClipboardList },
  { to: '/admin/results', label: 'Results', icon: BookOpen },
  {
    to: '/admin/fees',
    label: 'Fees',
    icon: Receipt,
    roles: ['school_admin', 'bursar', 'super_admin'],
  },
  { to: '/admin/cbt', label: 'CBT exams', icon: ClipboardList },
  {
    to: '/admin/settings',
    label: 'Settings',
    icon: Settings,
    roles: ['school_admin', 'super_admin'],
  },
];

export function StaffShell() {
  const [open, setOpen] = useState(false);
  const { data: config } = useConfig();
  const { data: session } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const showPlatform = config?.mode === 'saas' && session?.user.role === 'super_admin';
  const impersonatedBy = (
    session?.session as { impersonatedBy?: string | null } | undefined
  )?.impersonatedBy;
  const role = session?.user.role ?? '';
  const visible = navItems.filter((item) => !item.roles || item.roles.includes(role));
  const items: NavItem[] = showPlatform
    ? [...visible, { to: '/admin/platform', label: 'Platform', icon: Building2 }]
    : visible;

  async function stopImpersonating() {
    await fetch('/api/auth/admin/stop-impersonating', {
      method: 'POST',
      credentials: 'include',
    });
    await queryClient.invalidateQueries({ queryKey: ['session'] });
    navigate('/admin/platform', { replace: true });
  }

  async function signOut() {
    await fetch('/api/auth/sign-out', { method: 'POST', credentials: 'include' });
    await queryClient.invalidateQueries({ queryKey: ['session'] });
    navigate('/login', { replace: true });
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
          <ul className="flex flex-col gap-1">
            {items.map((item) => (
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
        </nav>

        <div className="border-t border-border p-3">
          <Button variant="ghost" className="w-full justify-start" onClick={signOut}>
            <LogOut className="size-5" aria-hidden="true" />
            Sign out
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
            <Button variant="ghost" onClick={stopImpersonating}>
              Stop impersonating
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
          <Outlet />
        </main>
      </div>
    </div>
  );
}

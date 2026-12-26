'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  UserCircle,
  History,
  Trophy,
  Users,
  ClipboardList,
  CheckSquare,
  Video,
  BarChart3,
  FileCheck,
  LogOut,
  Menu,
  X,
  GraduationCap,
  Search,
  ChevronRight,
  ClipboardCheck,
} from 'lucide-react';
import { Badge, Button, CommandItem, CommandPaletteModal, Skeleton, ThemeToggle } from '@mock/ui';
import { UserRole } from '@mock/types';
import { cn } from '@mock/utils';
import { useAuth } from '@/hooks/useAuth';

interface NavItem {
  label: string;
  href: string;
  section: string;
  icon: React.ReactNode;
}

const STUDENT_NAV: NavItem[] = [
  { label: 'Overview', href: '/student/dashboard', section: 'Workspace', icon: <LayoutDashboard className="h-4 w-4" /> },
  { label: 'Assessments', href: '/student/assessments', section: 'Workspace', icon: <ClipboardCheck className="h-4 w-4" /> },
  { label: 'Attempt History', href: '/student/history', section: 'Performance', icon: <History className="h-4 w-4" /> },
  { label: 'Leaderboard', href: '/student/leaderboard', section: 'Performance', icon: <Trophy className="h-4 w-4" /> },
  { label: 'My Profile', href: '/student/profile', section: 'Account', icon: <UserCircle className="h-4 w-4" /> },
];

const FACULTY_NAV: NavItem[] = [
  { label: 'Mission Control', href: '/faculty/dashboard', section: 'Workspace', icon: <LayoutDashboard className="h-4 w-4" /> },
  { label: 'Batches & CSV', href: '/faculty/batches', section: 'Operations', icon: <Users className="h-4 w-4" /> },
  { label: 'Test Assignments', href: '/faculty/assignments', section: 'Operations', icon: <ClipboardList className="h-4 w-4" /> },
  { label: 'R1 Eval Queue', href: '/faculty/evaluations', section: 'Evaluation', icon: <CheckSquare className="h-4 w-4" /> },
  { label: 'Group Discussions', href: '/faculty/gd', section: 'Evaluation', icon: <Video className="h-4 w-4" /> },
  { label: 'Submissions', href: '/faculty/submissions', section: 'Insights', icon: <FileCheck className="h-4 w-4" /> },
  { label: 'Batch Analytics', href: '/faculty/analytics', section: 'Insights', icon: <BarChart3 className="h-4 w-4" /> },
];

export const PortalShellLayout: React.FC<{
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}> = ({ title, subtitle, children }) => {
  const { user, loading: authLoading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const navItems = user?.role === UserRole.FACULTY ? FACULTY_NAV : STUDENT_NAV;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const groupedNav = useMemo(() => {
    const groups = new Map<string, NavItem[]>();
    for (const item of navItems) {
      const list = groups.get(item.section) ?? [];
      list.push(item);
      groups.set(item.section, list);
    }
    return Array.from(groups.entries());
  }, [navItems]);

  const commandItems: CommandItem[] = useMemo(
    () =>
      navItems.map((item) => ({
        id: item.href,
        label: item.label,
        section: item.section,
        icon: item.icon,
        onSelect: () => router.push(item.href),
      })),
    [navItems, router]
  );

  const handleLogout = async () => {
    await logout();
    router.replace('/login');
  };

  const initials =
    user?.name
      ?.split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((n) => n[0]?.toUpperCase())
      .join('') || 'PP';

  return (
    <div className="bg-candidate-ambient flex min-h-screen bg-[#f6f7fb] dark:bg-[#07080d]">
      {mobileOpen && (
        <div
          aria-hidden="true"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-30 bg-zinc-950/60 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Docked Studio Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-zinc-200/80 bg-white/95 backdrop-blur-xl transition-transform duration-200 dark:border-zinc-800/80 dark:bg-zinc-950/95 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-zinc-200/80 px-5 dark:border-zinc-800/80">
          <Link href="/" className="flex items-center gap-2.5 font-bold tracking-tight text-zinc-950 dark:text-white">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-teal-500 text-white shadow-sm shadow-blue-600/25">
              <GraduationCap className="h-4.5 w-4.5" />
            </span>
            <div className="flex flex-col">
              <span className="text-sm font-extrabold leading-none">PlacePrep</span>
              <span className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                {user?.role === UserRole.FACULTY ? 'Faculty Studio' : 'Candidate OS'}
              </span>
            </div>
          </Link>
          <button
            type="button"
            suppressHydrationWarning
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="Portal Navigation" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {groupedNav.map(([section, items]) => (
            <div key={section}>
              <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-widest text-zinc-600 dark:text-zinc-400">
                {section}
              </p>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        'group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-150',
                        active
                          ? 'bg-zinc-100 text-zinc-950 dark:bg-zinc-900 dark:text-white'
                          : 'text-zinc-600 hover:bg-zinc-100/70 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900/60 dark:hover:text-zinc-100'
                      )}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1/2 h-4 w-1 -translate-y-1/2 rounded-r-full bg-blue-600 dark:bg-blue-400"
                        />
                      )}
                      <span
                        className={cn(
                          'transition-colors',
                          active
                            ? 'text-blue-600 dark:text-blue-400'
                            : 'text-zinc-400 group-hover:text-zinc-700 dark:text-zinc-500 dark:group-hover:text-zinc-300'
                        )}
                      >
                        {item.icon}
                      </span>
                      <span className="flex-1 truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-zinc-200/80 p-3.5 dark:border-zinc-800/80">
          {authLoading && !user ? (
            <div
              aria-hidden="true"
              className="mb-3 flex items-center gap-2.5 rounded-xl border border-zinc-200/70 bg-zinc-50/80 p-2.5 dark:border-zinc-800/80 dark:bg-zinc-900/70"
            >
              <Skeleton className="h-8 w-8 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <Skeleton variant="text" className="h-3 w-20" />
                  <Skeleton className="h-4 w-12 rounded-full" />
                </div>
                <Skeleton variant="text" className="h-2.5 w-28" />
              </div>
            </div>
          ) : (
            user && (
              <div className="mb-3 flex items-center gap-2.5 rounded-xl border border-zinc-200/70 bg-zinc-50/80 p-2.5 dark:border-zinc-800/80 dark:bg-zinc-900/70">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-900 text-xs font-bold text-white dark:bg-blue-500">
                  {initials}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <p className="truncate text-xs font-semibold text-zinc-900 dark:text-white">
                      {user.name}
                    </p>
                    <Badge tone={user.role === UserRole.FACULTY ? 'warning' : 'info'}>
                      {user.role}
                    </Badge>
                  </div>
                  <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                    {user.email}
                  </p>
                </div>
              </div>
            )
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={handleLogout}
            className="w-full justify-start text-zinc-600 dark:text-zinc-400"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-zinc-200/80 bg-white/80 px-4 backdrop-blur-md dark:border-zinc-800/80 dark:bg-zinc-950/80 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              suppressHydrationWarning
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="rounded-xl border border-zinc-200 p-2 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                <span>PlacePrep</span>
                <ChevronRight aria-hidden="true" className="h-3 w-3 shrink-0" />
                <h1 className="truncate text-xs font-bold text-zinc-900 dark:text-zinc-100">
                  {title}
                </h1>
              </div>
              {subtitle && (
                <p className="truncate text-xs text-zinc-600 dark:text-zinc-400">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              suppressHydrationWarning
              onClick={() => setPaletteOpen(true)}
              className="hidden items-center gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50/80 px-3 py-1.5 text-xs text-zinc-500 transition-colors hover:border-zinc-300 hover:bg-white hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-zinc-200 sm:inline-flex"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Quick jump...</span>
              <kbd className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400">
                Ctrl K
              </kbd>
            </button>
            <ThemeToggle />
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-[1400px] flex-1 overflow-x-hidden p-4 lg:p-7">{children}</main>
      </div>

      <CommandPaletteModal
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        items={commandItems}
      />
    </div>
  );
};

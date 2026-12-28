'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ShieldCheck,
  LayoutDashboard,
  Building2,
  Users,
  BookOpen,
  Sliders,
  ListChecks,
  UserCheck,
  Video,
  Cpu,
  ShieldAlert,
  BarChart3,
  FileSpreadsheet,
  ScrollText,
  LogOut,
  Menu,
  X,
  ChevronRight,
  ClipboardCheck,
} from 'lucide-react';
import { Badge, Button, Skeleton, ThemeToggle } from '@mock/ui';
import { cn } from '@mock/utils';
import { useAdminAuth } from '@/hooks/useAdminAuth';

interface AdminNavItem {
  label: string;
  href: string;
  section: string;
  icon: React.ReactNode;
}

const ADMIN_NAV: AdminNavItem[] = [
  { label: 'Command Center', href: '/', section: 'Governance', icon: <LayoutDashboard className="h-4 w-4" /> },
  { label: 'Organizations', href: '/organizations', section: 'Governance', icon: <Building2 className="h-4 w-4" /> },
  { label: 'Users & Bulk Import', href: '/users', section: 'Governance', icon: <Users className="h-4 w-4" /> },
  { label: 'Question Bank', href: '/questions', section: 'Curriculum', icon: <BookOpen className="h-4 w-4" /> },
  { label: 'Assessments', href: '/assessments', section: 'Curriculum', icon: <ClipboardCheck className="h-4 w-4" /> },
  { label: 'Round Config', href: '/rounds', section: 'Curriculum', icon: <Sliders className="h-4 w-4" /> },
  { label: 'Rubric Manager', href: '/rubrics', section: 'Curriculum', icon: <ListChecks className="h-4 w-4" /> },
  { label: 'Evaluators', href: '/evaluators', section: 'Operations', icon: <UserCheck className="h-4 w-4" /> },
  { label: 'GD Management', href: '/gd-management', section: 'Operations', icon: <Video className="h-4 w-4" /> },
  { label: 'AI Config (R5)', href: '/ai-settings', section: 'Operations', icon: <Cpu className="h-4 w-4" /> },
  { label: 'Proctoring', href: '/proctoring', section: 'Operations', icon: <ShieldAlert className="h-4 w-4" /> },
  { label: 'Analytics', href: '/analytics', section: 'Insights', icon: <BarChart3 className="h-4 w-4" /> },
  { label: 'Report Center', href: '/reports', section: 'Insights', icon: <FileSpreadsheet className="h-4 w-4" /> },
  { label: 'Audit Logs', href: '/audit-logs', section: 'Insights', icon: <ScrollText className="h-4 w-4" /> },
];

export const AdminSidebarLayout: React.FC<{
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}> = ({ title, subtitle, children }) => {
  const { user, loading: authLoading, logout } = useAdminAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const groupedNav = useMemo(() => {
    const groups = new Map<string, AdminNavItem[]>();
    for (const item of ADMIN_NAV) {
      const list = groups.get(item.section) ?? [];
      list.push(item);
      groups.set(item.section, list);
    }
    return Array.from(groups.entries());
  }, []);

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
      .join('') || 'SA';

  return (
    <div className="flex min-h-screen bg-[#fafafa] dark:bg-[#09090b]">
      {mobileOpen && (
        <div
          aria-hidden="true"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-30 bg-zinc-950/60 backdrop-blur-xs lg:hidden"
        />
      )}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-zinc-200/80 bg-white transition-transform duration-200 dark:border-zinc-800/80 dark:bg-zinc-950 lg:static lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-zinc-200/80 px-5 dark:border-zinc-800/80">
          <Link href="/" className="flex items-center gap-2.5 font-bold tracking-tight text-zinc-950 dark:text-white">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-600 text-white shadow-sm shadow-teal-600/25">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <div className="flex flex-col">
              <span className="text-sm leading-none">PlacePrep</span>
              <span className="mt-0.5 text-[10px] font-medium text-teal-600 dark:text-teal-400">
                Super Admin
              </span>
            </div>
          </Link>
          <button
            type="button"
            suppressHydrationWarning
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900 lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="Super Admin Navigation" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {groupedNav.map(([section, items]) => (
            <div key={section}>
              <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-widest text-zinc-600 dark:text-zinc-400">
                {section}
              </p>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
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
                          className="absolute left-0 top-1/2 h-4 w-1 -translate-y-1/2 rounded-r-full bg-teal-600 dark:bg-teal-400"
                        />
                      )}
                      <span
                        className={cn(
                          'transition-colors',
                          active
                            ? 'text-teal-600 dark:text-teal-400'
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
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-2.5 border-b border-zinc-200/80 bg-white/80 px-4 backdrop-blur-md dark:border-zinc-800/80 dark:bg-zinc-950/80 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              suppressHydrationWarning
              onClick={() => setMobileOpen(true)}
              aria-label="Open sidebar"
              className="rounded-xl border border-zinc-200 p-2 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                <span>Admin Console</span>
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

          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            {authLoading && !user ? (
              <Skeleton className="h-8 w-20 rounded-xl" />
            ) : (
              user && (
                <div className="flex items-center gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50/90 px-2 py-1 dark:border-zinc-800 dark:bg-zinc-900/75">
                  <span className="hidden h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-teal-600 text-[10px] font-bold text-white sm:flex">
                    {initials}
                  </span>
                  <span className="hidden max-w-[120px] truncate text-xs font-semibold text-zinc-900 dark:text-white md:inline">
                    {user.name}
                  </span>
                  <Badge tone="success">
                    {user.role === 'SUPER_ADMIN' ? 'ADMIN' : user.role}
                  </Badge>
                </div>
              )
            )}
            <ThemeToggle />
            <Button
              variant="ghost"
              size="sm"
              onClick={handleLogout}
              aria-label="Sign Out"
              className="h-8 border border-zinc-200/80 px-2.5 text-zinc-700 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-zinc-800 dark:text-zinc-300 dark:hover:border-rose-900/60 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Sign Out</span>
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 overflow-x-hidden p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
};

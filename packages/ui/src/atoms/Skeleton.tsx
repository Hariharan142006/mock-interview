import React from 'react';
import { cn } from '@mock/utils';

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'circle' | 'text';
  shimmer?: boolean;
}

const VARIANT_CLASSES: Record<NonNullable<SkeletonProps['variant']>, string> = {
  default: 'rounded-xl',
  circle: 'rounded-full',
  text: 'rounded-md h-3.5',
};

/** Atomic shimmer skeleton block. */
export const Skeleton: React.FC<SkeletonProps> = ({
  variant = 'default',
  shimmer = true,
  className,
  ...props
}) => {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'relative overflow-hidden bg-zinc-200/80 dark:bg-zinc-800/80',
        VARIANT_CLASSES[variant],
        className
      )}
      {...props}
    >
      {shimmer && (
        <span className="pointer-events-none absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/60 to-transparent dark:via-white/[0.08]" />
      )}
    </div>
  );
};

export interface SkeletonTextProps {
  lines?: number;
  className?: string;
  lastLineWidth?: string;
}

/** Multi-line text placeholder skeleton. */
export const SkeletonText: React.FC<SkeletonTextProps> = ({
  lines = 3,
  className,
  lastLineWidth = 'w-2/3',
}) => {
  return (
    <div className={cn('space-y-2.5', className)} aria-hidden="true">
      {Array.from({ length: lines }).map((_, idx) => (
        <Skeleton
          key={idx}
          variant="text"
          className={cn(idx === lines - 1 && lines > 1 ? lastLineWidth : 'w-full')}
        />
      ))}
    </div>
  );
};

/** Skeleton matching the MetricTile card anatomy. */
export const MetricTileSkeleton: React.FC<{ className?: string }> = ({ className }) => {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-12px_rgba(0,0,0,0.05)] dark:border-zinc-800/80 dark:bg-zinc-900/75',
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <Skeleton variant="text" className="h-3 w-24" />
        <Skeleton className="h-8 w-8 rounded-xl" />
      </div>
      <div className="mt-3.5 space-y-2">
        <Skeleton className="h-7 w-20 rounded-lg" />
        <Skeleton variant="text" className="h-3 w-32" />
      </div>
    </div>
  );
};

export interface CardSkeletonProps {
  className?: string;
  lines?: number;
  hasHeader?: boolean;
  hasFooter?: boolean;
}

/** Generic structured card skeleton matching Card surface tokens. */
export const CardSkeleton: React.FC<CardSkeletonProps> = ({
  className,
  lines = 3,
  hasHeader = true,
  hasFooter = false,
}) => {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-12px_rgba(0,0,0,0.06)] dark:border-zinc-800/80 dark:bg-zinc-900/75',
        className
      )}
    >
      {hasHeader && (
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="space-y-2">
            <Skeleton className="h-5 w-40 rounded-lg" />
            <Skeleton variant="text" className="h-3 w-56" />
          </div>
          <Skeleton className="h-6 w-16 rounded-full" />
        </div>
      )}
      <SkeletonText lines={lines} />
      {hasFooter && (
        <div className="mt-5 flex items-center justify-end gap-2 border-t border-zinc-100 pt-4 dark:border-zinc-800/80">
          <Skeleton className="h-8 w-20 rounded-xl" />
          <Skeleton className="h-8 w-24 rounded-xl" />
        </div>
      )}
    </div>
  );
};

export interface TableSkeletonProps {
  columns?: number;
  rows?: number;
  showToolbar?: boolean;
  className?: string;
}

const COLUMN_WIDTHS = ['w-36', 'w-28', 'w-24', 'w-20', 'w-32', 'w-16'];

/** Standalone DataTable shimmer skeleton. */
export const TableSkeleton: React.FC<TableSkeletonProps> = ({
  columns = 5,
  rows = 5,
  showToolbar = false,
  className,
}) => {
  return (
    <div className={cn('space-y-4', className)} role="status" aria-label="Loading table data">
      {showToolbar && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200/90 bg-white p-4 dark:border-zinc-800/80 dark:bg-zinc-900/75">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <Skeleton className="h-9 w-64 rounded-xl" />
            <Skeleton className="h-9 w-36 rounded-xl" />
            <Skeleton className="h-9 w-36 rounded-xl" />
          </div>
          <Skeleton className="h-9 w-32 rounded-xl" />
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:border-zinc-800/80 dark:bg-zinc-900/75">
        <div className="grid gap-4 border-b border-zinc-200/80 bg-zinc-50/90 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900/90" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
          {Array.from({ length: columns }).map((_, idx) => (
            <Skeleton key={idx} variant="text" className="h-3 w-20" />
          ))}
        </div>
        <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
          {Array.from({ length: rows }).map((_, rowIdx) => (
            <div
              key={rowIdx}
              className="grid items-center gap-4 px-4 py-3.5"
              style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: columns }).map((__, colIdx) => (
                <Skeleton
                  key={colIdx}
                  variant="text"
                  className={cn(
                    'h-4',
                    colIdx === columns - 1
                      ? 'ml-auto w-20'
                      : COLUMN_WIDTHS[(rowIdx + colIdx) % COLUMN_WIDTHS.length]
                  )}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <span className="sr-only">Loading table data...</span>
    </div>
  );
};

export interface DashboardSkeletonProps {
  metricCount?: number;
  hasChart?: boolean;
  hasTable?: boolean;
  accent?: 'brand' | 'teal';
  className?: string;
}

/** Complete workspace dashboard skeleton with metrics, charts, and table placeholders. */
export const DashboardSkeleton: React.FC<DashboardSkeletonProps> = ({
  metricCount = 4,
  hasChart = true,
  hasTable = true,
  accent = 'brand',
  className,
}) => {
  const bannerBorder =
    accent === 'teal'
      ? 'border-teal-200/60 dark:border-teal-900/40'
      : 'border-blue-200/60 dark:border-blue-900/40';

  return (
    <div className={cn('space-y-6', className)} role="status" aria-label="Loading workspace">
      {/* Top Hero / Banner placeholder */}
      <div
        className={cn(
          'flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:bg-zinc-900/75',
          bannerBorder
        )}
      >
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <Skeleton className="h-5 w-24 rounded-full" />
            <Skeleton className="h-5 w-32 rounded-full" />
          </div>
          <Skeleton className="h-7 w-72 max-w-full rounded-lg" />
          <Skeleton variant="text" className="h-3.5 w-96 max-w-full" />
        </div>
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-9 w-28 rounded-xl" />
          <Skeleton className="h-9 w-32 rounded-xl" />
        </div>
      </div>

      {/* Metrics grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: metricCount }).map((_, idx) => (
          <MetricTileSkeleton key={idx} />
        ))}
      </div>

      {/* Charts / Cards grid */}
      {hasChart && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="lg:col-span-2 rounded-2xl border border-zinc-200/90 bg-white p-5 dark:border-zinc-800/80 dark:bg-zinc-900/75">
            <div className="mb-4 flex items-center justify-between">
              <div className="space-y-1.5">
                <Skeleton className="h-5 w-44 rounded-lg" />
                <Skeleton variant="text" className="h-3 w-64" />
              </div>
              <Skeleton className="h-7 w-24 rounded-lg" />
            </div>
            <Skeleton className="h-56 w-full rounded-xl" />
          </div>
          <CardSkeleton lines={5} hasFooter />
        </div>
      )}

      {/* Data Table placeholder */}
      {hasTable && <TableSkeleton columns={5} rows={4} />}
      <span className="sr-only">Loading dashboard content...</span>
    </div>
  );
};

export interface ExamWorkspaceSkeletonProps {
  mode?: 'split' | 'mcq' | 'media';
  label?: string;
  className?: string;
}

/** Focused test/exam workspace skeleton matching Round 1-6 full-screen layouts. */
export const ExamWorkspaceSkeleton: React.FC<ExamWorkspaceSkeletonProps> = ({
  mode = 'mcq',
  label = 'Initializing secure exam workspace...',
  className,
}) => {
  return (
    <div
      role="status"
      aria-label={label}
      className={cn(
        'flex min-h-screen flex-col bg-[#F7F8FA] dark:bg-[#07080d] lg:h-screen lg:overflow-hidden',
        className
      )}
    >
      {/* Top Unstop-Style Exam Header Skeleton */}
      <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-zinc-200 bg-white px-4 dark:border-zinc-800 dark:bg-zinc-950 lg:px-6">
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-8 w-8 rounded-lg" />
          <div className="hidden space-y-1.5 sm:block">
            <Skeleton className="h-3.5 w-20 rounded-md" />
            <Skeleton variant="text" className="h-2.5 w-28" />
          </div>
        </div>
        <div className="hidden items-center gap-1.5 md:flex">
          <Skeleton className="h-8 w-8 rounded-lg" />
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-8 rounded-lg" />
          ))}
          <Skeleton className="h-8 w-8 rounded-lg" />
          <Skeleton className="h-8 w-12 rounded-lg" />
        </div>
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-8 w-24 rounded-lg" />
          <Skeleton className="h-8 w-28 rounded-lg" />
        </div>
      </header>

      {/* Split Body Layout */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
        {mode === 'split' && (
          <>
            <div className="space-y-4 bg-[#F7F8FA] p-6 dark:bg-zinc-950/90 lg:col-span-5 lg:px-8">
              <div className="flex items-center justify-between">
                <Skeleton variant="text" className="h-3 w-40" />
                <Skeleton className="h-4 w-20 rounded-md" />
              </div>
              <div className="flex items-center gap-3 border-b border-zinc-200/80 pb-3 dark:border-zinc-800">
                <Skeleton className="h-5 w-28 rounded-md" />
                <Skeleton className="h-5 w-16 rounded-md" />
              </div>
              <Skeleton className="h-6 w-3/4 rounded-lg" />
              <SkeletonText lines={5} />
              <Skeleton className="h-28 w-full rounded-xl" />
            </div>

            <div className="flex flex-col border-t border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/50 lg:col-span-7 lg:border-l lg:border-t-0">
              <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
                <Skeleton className="h-8 w-36 rounded-xl" />
                <div className="flex items-center gap-2">
                  <Skeleton className="h-8 w-24 rounded-xl" />
                  <Skeleton className="h-8 w-28 rounded-xl" />
                </div>
              </div>
              <div className="flex-1 space-y-3 p-6">
                <Skeleton variant="text" className="h-4 w-2/3" />
                <Skeleton variant="text" className="h-4 w-1/2" />
                <Skeleton variant="text" className="h-4 w-5/6" />
                <Skeleton variant="text" className="h-4 w-3/5" />
                <Skeleton variant="text" className="h-4 w-4/5" />
              </div>
            </div>
          </>
        )}

        {mode === 'mcq' && (
          <>
            <div className="space-y-4 bg-[#F7F8FA] p-6 dark:bg-zinc-950/90 lg:col-span-6 lg:px-8">
              <div className="flex items-center justify-between">
                <Skeleton variant="text" className="h-3 w-44" />
                <Skeleton className="h-4 w-20 rounded-md" />
              </div>
              <div className="flex items-center gap-3 border-b border-zinc-200/80 pb-3 dark:border-zinc-800">
                <Skeleton className="h-5 w-28 rounded-md" />
                <Skeleton className="h-5 w-16 rounded-md" />
              </div>
              <Skeleton className="h-6 w-4/5 rounded-lg" />
              <SkeletonText lines={4} />
            </div>
            <div className="space-y-4 border-t border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900/50 lg:col-span-6 lg:border-l lg:border-t-0 lg:px-8">
              <Skeleton className="h-5 w-24 rounded-md" />
              <div className="space-y-3 pt-1">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-14 w-full rounded-xl" />
                ))}
              </div>
            </div>
          </>
        )}

        {mode === 'media' && (
          <>
            <div className="space-y-4 bg-[#F7F8FA] p-6 dark:bg-zinc-950/90 lg:col-span-5 lg:px-8">
              <Skeleton className="h-5 w-40 rounded-md" />
              <CardSkeleton lines={4} />
              <CardSkeleton lines={3} />
            </div>
            <div className="space-y-4 border-t border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900/50 lg:col-span-7 lg:border-l lg:border-t-0">
              <Skeleton className="h-[420px] w-full rounded-2xl" />
              <div className="flex items-center justify-center gap-3">
                <Skeleton className="h-10 w-10 rounded-full" />
                <Skeleton className="h-10 w-10 rounded-full" />
                <Skeleton className="h-10 w-28 rounded-full" />
              </div>
            </div>
          </>
        )}
      </div>

      {/* Bottom Sticky Action Footer Skeleton */}
      <footer className="flex h-16 shrink-0 items-center justify-between border-t border-zinc-200 bg-white px-4 dark:border-zinc-800 dark:bg-zinc-950 lg:px-6">
        <Skeleton className="h-9 w-24 rounded-lg" />
        <div className="flex items-center gap-3">
          <Skeleton className="h-9 w-24 rounded-lg" />
          <Skeleton className="h-9 w-16 rounded-lg" />
          <Skeleton className="h-9 w-24 rounded-lg" />
        </div>
      </footer>

      <span className="sr-only">{label}</span>
    </div>
  );
};

export interface ShellSkeletonProps {
  portal?: 'candidate' | 'faculty' | 'admin';
  metricCount?: number;
  hasChart?: boolean;
  hasTable?: boolean;
}

/** App shell skeleton matching PortalShellLayout and AdminSidebarLayout (sidebar + sticky header + dashboard grid). */
export const ShellSkeleton: React.FC<ShellSkeletonProps> = ({
  portal = 'candidate',
  metricCount = 4,
  hasChart = true,
  hasTable = true,
}) => {
  const accent = portal === 'admin' ? 'teal' : 'brand';
  return (
    <div
      className={cn(
        'flex min-h-screen',
        portal === 'admin'
          ? 'bg-zinc-50 dark:bg-[#09090b]'
          : 'bg-[#f6f7fb] dark:bg-[#07080d]'
      )}
    >
      {/* Desktop Sidebar Skeleton */}
      <aside
        aria-hidden="true"
        className="hidden w-64 shrink-0 flex-col border-r border-zinc-200/80 bg-white/95 dark:border-zinc-800/80 dark:bg-zinc-950/90 lg:flex"
      >
        <div className="flex h-16 items-center gap-2.5 border-b border-zinc-200/80 px-4 dark:border-zinc-800/80">
          <Skeleton className="h-9 w-9 rounded-xl" />
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-24 rounded-md" />
            <Skeleton variant="text" className="h-2.5 w-20" />
          </div>
        </div>
        <div className="flex-1 space-y-5 p-3">
          {Array.from({ length: 3 }).map((_, grp) => (
            <div key={grp} className="space-y-2">
              <Skeleton variant="text" className="mx-2 h-2.5 w-20" />
              {Array.from({ length: grp === 1 ? 4 : 3 }).map((__, idx) => (
                <div key={idx} className="flex items-center gap-2.5 px-2.5 py-2">
                  <Skeleton className="h-4 w-4 rounded-md" />
                  <Skeleton variant="text" className="h-3.5 w-28" />
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="border-t border-zinc-200/80 p-3.5 dark:border-zinc-800/80">
          <div className="mb-3 flex items-center gap-2.5 rounded-xl border border-zinc-200/70 bg-zinc-50/80 p-2.5 dark:border-zinc-800/80 dark:bg-zinc-900/70">
            <Skeleton className="h-8 w-8 shrink-0 rounded-lg" />
            <div className="flex-1 space-y-1.5">
              <Skeleton variant="text" className="h-3 w-24" />
              <Skeleton variant="text" className="h-2.5 w-32" />
            </div>
          </div>
          <Skeleton className="h-8 w-full rounded-xl" />
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header
          aria-hidden="true"
          className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-zinc-200/80 bg-white/85 px-4 backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-950/80 lg:px-8"
        >
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-44 rounded-md" />
            <Skeleton variant="text" className="h-3 w-64 max-w-[45vw]" />
          </div>
          <div className="flex items-center gap-2.5">
            <Skeleton className="hidden h-9 w-44 rounded-xl sm:block" />
            <Skeleton className="h-9 w-9 rounded-xl" />
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 lg:p-8">
          <DashboardSkeleton
            accent={accent}
            metricCount={metricCount}
            hasChart={hasChart}
            hasTable={hasTable}
          />
        </main>
      </div>
    </div>
  );
};

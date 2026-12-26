import React from 'react';
import { cn } from '@mock/utils';

export interface MetricTileProps {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon?: React.ReactNode;
  tone?: 'default' | 'brand' | 'teal' | 'amber' | 'rose';
  className?: string;
}

const ACCENT_STYLES: Record<NonNullable<MetricTileProps['tone']>, { iconBg: string; value: string }> = {
  default: {
    iconBg: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
    value: 'text-zinc-950 dark:text-white',
  },
  brand: {
    iconBg: 'bg-blue-50 text-blue-600 dark:bg-blue-950/70 dark:text-blue-400',
    value: 'text-blue-600 dark:text-blue-400',
  },
  teal: {
    iconBg: 'bg-teal-50 text-teal-600 dark:bg-teal-950/70 dark:text-teal-400',
    value: 'text-teal-600 dark:text-teal-400',
  },
  amber: {
    iconBg: 'bg-amber-50 text-amber-600 dark:bg-amber-950/70 dark:text-amber-400',
    value: 'text-amber-600 dark:text-amber-400',
  },
  rose: {
    iconBg: 'bg-rose-50 text-rose-600 dark:bg-rose-950/70 dark:text-rose-400',
    value: 'text-rose-600 dark:text-rose-400',
  },
};

export const MetricTile: React.FC<MetricTileProps> = ({
  label,
  value,
  hint,
  icon,
  tone = 'default',
  className,
}) => {
  const styles = ACCENT_STYLES[tone];

  return (
    <div
      className={cn(
        'group relative overflow-hidden rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-12px_rgba(0,0,0,0.05)] transition-all duration-150 hover:border-zinc-300 dark:border-zinc-800/80 dark:bg-zinc-900/75 dark:hover:border-zinc-700',
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
          {label}
        </p>
        {icon && (
          <span
            className={cn(
              'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-transform duration-150 group-hover:scale-105',
              styles.iconBg
            )}
          >
            {icon}
          </span>
        )}
      </div>

      <p className={cn('mt-2.5 text-3xl font-bold tracking-tight tabular-nums', styles.value)}>
        {value}
      </p>

      {hint && <p className="mt-1.5 text-xs text-zinc-600 dark:text-zinc-400">{hint}</p>}
    </div>
  );
};

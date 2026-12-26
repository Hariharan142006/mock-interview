import React from 'react';
import { GraduationCap, ShieldCheck } from 'lucide-react';
import { cn } from '@mock/utils';

export interface PageLoaderProps {
  title?: string;
  subtitle?: string;
  portal?: 'candidate' | 'faculty' | 'admin';
  brandLabel?: string;
  fullScreen?: boolean;
  className?: string;
}

/** Branded full-screen or section loading screen with deterministic orbital progress indicator. */
export const PageLoader: React.FC<PageLoaderProps> = ({
  title = 'Loading workspace',
  subtitle = 'Synchronizing session state and preparing your environment...',
  portal = 'candidate',
  brandLabel = 'PlacePrep',
  fullScreen = true,
  className,
}) => {
  const isAdmin = portal === 'admin';
  const BrandIcon = isAdmin ? ShieldCheck : GraduationCap;

  const badgeGradient = isAdmin
    ? 'from-teal-500 to-emerald-600 shadow-teal-500/25'
    : 'from-blue-600 to-indigo-600 shadow-blue-600/25';

  const ringColor = isAdmin
    ? 'border-t-teal-500 border-r-emerald-400/50 dark:border-t-teal-400'
    : 'border-t-blue-600 border-r-indigo-400/50 dark:border-t-blue-400';

  const glowClass = isAdmin
    ? 'bg-teal-500/12 dark:bg-teal-500/15'
    : 'bg-blue-500/12 dark:bg-blue-500/15';

  const barGradient = isAdmin
    ? 'from-teal-500 via-emerald-400 to-teal-500'
    : 'from-blue-600 via-indigo-500 to-blue-600';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={title}
      className={cn(
        'relative flex flex-col items-center justify-center overflow-hidden px-4',
        fullScreen
          ? 'min-h-screen w-full bg-[#f6f7fb] dark:bg-[#07080d]'
          : 'min-h-[60vh] w-full rounded-2xl',
        className
      )}
    >
      {/* Subtle architectural ambient glow */}
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute left-1/2 top-1/2 h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl',
          glowClass
        )}
      />

      <div className="relative z-10 flex w-full max-w-sm flex-col items-center rounded-3xl border border-zinc-200/80 bg-white/85 px-8 py-9 text-center shadow-[0_12px_40px_-16px_rgba(0,0,0,0.12)] backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-900/80 dark:shadow-[0_12px_40px_-16px_rgba(0,0,0,0.5)]">
        {/* Orbital Brand Mark */}
        <div className="relative mb-6 flex h-16 w-16 items-center justify-center">
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-2xl border-2 border-zinc-200/70 dark:border-zinc-800/80"
          />
          <span
            aria-hidden="true"
            className={cn(
              'absolute inset-0 animate-spin rounded-2xl border-2 border-transparent',
              ringColor
            )}
          />
          <div
            className={cn(
              'flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-lg',
              badgeGradient
            )}
          >
            <BrandIcon className="h-5 w-5" />
          </div>
        </div>

        {/* Brand & Title */}
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400 dark:text-zinc-500">
          {brandLabel} &bull;{' '}
          {portal === 'admin'
            ? 'Super Admin Console'
            : portal === 'faculty'
              ? 'Faculty Studio'
              : 'Candidate OS'}
        </p>
        <h2 className="mt-2 text-base font-semibold tracking-tight text-zinc-900 dark:text-white">
          {title}
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
          {subtitle}
        </p>

        {/* Smooth Indeterminate Progress Track */}
        <div className="mt-6 h-1.5 w-48 overflow-hidden rounded-full bg-zinc-200/80 dark:bg-zinc-800">
          <div
            className={cn(
              'h-full w-full origin-left animate-loader-indeterminate rounded-full bg-gradient-to-r',
              barGradient
            )}
          />
        </div>
      </div>
    </div>
  );
};

'use client';

import React from 'react';
import { Clock, AlertTriangle, Maximize2 } from 'lucide-react';
import { Button, ThemeToggle } from '@mock/ui';
import { cn, formatDuration } from '@mock/utils';

export interface ServerTimerBarProps {
  title: string;
  remainingSeconds: number;
  saving: boolean;
  lastSavedAt: string | null;
  saveError: string | null;
  onSubmit: () => void;
  submitting: boolean;
}

export const ServerTimerBar: React.FC<ServerTimerBarProps> = ({
  title,
  remainingSeconds,
  saving,
  lastSavedAt,
  saveError,
  onSubmit,
  submitting,
}) => {
  const isUrgent = remainingSeconds > 0 && remainingSeconds <= 120;

  const enterFullscreen = () => {
    if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => undefined);
    }
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-zinc-200/80 bg-white/90 px-4 backdrop-blur-md dark:border-zinc-800/80 dark:bg-zinc-950/90 lg:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <span className="truncate text-sm font-bold tracking-tight text-zinc-950 dark:text-white sm:text-base">
          {title}
        </span>
        <span className="hidden items-center gap-2 rounded-full border border-zinc-200/80 bg-zinc-50 px-2.5 py-1 text-[11px] font-medium text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 sm:inline-flex">
          <span
            className={cn(
              'h-2 w-2 rounded-full',
              saveError
                ? 'bg-rose-500'
                : saving
                  ? 'animate-pulse bg-amber-500'
                  : 'bg-emerald-500'
            )}
          />
          {saveError
            ? saveError
            : saving
              ? 'Saving...'
              : lastSavedAt
                ? `Saved ${new Date(lastSavedAt).toLocaleTimeString()}`
                : 'Autosave live'}
        </span>
      </div>

      <div className="flex items-center gap-2.5">
        <div
          className={cn(
            'inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 font-mono text-sm font-bold tabular-nums',
            isUrgent
              ? 'animate-pulse border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-300'
              : 'border-zinc-200 bg-zinc-100 text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100'
          )}
        >
          {isUrgent ? <AlertTriangle className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5 text-blue-500" />}
          <span>{formatDuration(remainingSeconds)}</span>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={enterFullscreen}
          aria-label="Enter fullscreen"
          className="hidden sm:inline-flex"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </Button>

        <ThemeToggle />

        <Button type="button" variant="danger" size="sm" loading={submitting} onClick={onSubmit}>
          Finish & Submit
        </Button>
      </div>
    </header>
  );
};

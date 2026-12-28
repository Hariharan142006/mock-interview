'use client';

import React, { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTheme } from 'next-themes';
import { Moon, Sun } from 'lucide-react';
import { cn } from '@mock/utils';

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void) => {
    ready: Promise<void>;
  };
};

export const ThemeToggle: React.FC = () => {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div
        aria-hidden="true"
        className="h-8 w-[54px] shrink-0 rounded-full border border-zinc-200 bg-zinc-100/80 dark:border-zinc-800 dark:bg-zinc-900"
      />
    );
  }

  const isDark = resolvedTheme === 'dark';

  const handleToggle = () => {
    const nextTheme = isDark ? 'light' : 'dark';
    const doc = document as ViewTransitionDocument;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (!doc.startViewTransition || prefersReducedMotion || !buttonRef.current) {
      setTheme(nextTheme);
      return;
    }

    const rect = buttonRef.current.getBoundingClientRect();
    const originX = rect.left + rect.width / 2;
    const originY = rect.top + rect.height / 2;
    const endRadius = Math.hypot(
      Math.max(originX, window.innerWidth - originX),
      Math.max(originY, window.innerHeight - originY)
    );

    const transition = doc.startViewTransition(() => {
      flushSync(() => {
        setTheme(nextTheme);
      });
    });

    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${originX}px ${originY}px)`,
              `circle(${endRadius}px at ${originX}px ${originY}px)`,
            ],
          },
          {
            duration: 460,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)',
          }
        );
      })
      .catch(() => undefined);
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      role="switch"
      aria-checked={isDark}
      suppressHydrationWarning
      onClick={handleToggle}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={cn(
        'group relative inline-flex h-8 w-[54px] shrink-0 items-center rounded-full border p-[3px] transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 active:scale-95 dark:focus-visible:ring-offset-zinc-950',
        isDark
          ? 'border-indigo-500/40 bg-gradient-to-r from-slate-900 via-indigo-950/90 to-cyan-950/80 shadow-[inset_0_1px_2px_rgba(0,0,0,0.5),0_0_14px_-4px_rgba(56,189,248,0.45)]'
          : 'border-amber-300/80 bg-gradient-to-r from-amber-100/90 via-zinc-50 to-sky-100/80 shadow-[inset_0_1px_2px_rgba(0,0,0,0.06),0_0_14px_-4px_rgba(245,158,11,0.35)]'
      )}
    >
      {/* Symbiotic opposing sun & moon orbital beacons */}
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute left-1.5 flex h-5 w-5 items-center justify-center transition-all duration-300',
          isDark ? 'scale-90 text-amber-300/60 opacity-70' : 'scale-50 opacity-0'
        )}
      >
        <Sun className="h-3 w-3" />
      </span>
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute right-1.5 flex h-5 w-5 items-center justify-center transition-all duration-300',
          isDark ? 'scale-50 opacity-0' : 'scale-90 text-indigo-500/65 opacity-75'
        )}
      >
        <Moon className="h-3 w-3" />
      </span>

      {/* Symbiotic sliding & morphing core */}
      <span
        aria-hidden="true"
        className={cn(
          'relative flex h-6 w-6 items-center justify-center rounded-full shadow-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]',
          isDark
            ? 'translate-x-6 bg-zinc-950 text-cyan-300 ring-1 ring-cyan-400/50 shadow-[0_0_10px_rgba(34,211,238,0.45)]'
            : 'translate-x-0 bg-white text-amber-500 ring-1 ring-amber-300/80 shadow-[0_2px_8px_rgba(245,158,11,0.35)]'
        )}
      >
        <Sun
          className={cn(
            'absolute h-3.5 w-3.5 transition-all duration-300',
            isDark ? 'rotate-90 scale-0 opacity-0' : 'rotate-0 scale-100 opacity-100'
          )}
        />
        <Moon
          className={cn(
            'absolute h-3.5 w-3.5 transition-all duration-300',
            isDark ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-0 opacity-0'
          )}
        />
      </span>
    </button>
  );
};

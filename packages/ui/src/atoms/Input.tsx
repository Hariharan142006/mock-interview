import React from 'react';
import { cn } from '@mock/utils';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ hasError = false, className, ...props }, ref) => {
    const hasCustomWidth = /\bw-\S+/.test(className ?? '');
    return (
      <input
        ref={ref}
        suppressHydrationWarning
        className={cn(
          !hasCustomWidth && 'w-full',
          'rounded-xl border bg-white px-3.5 py-2 text-sm text-zinc-900 shadow-2xs transition-colors placeholder:text-zinc-400 focus:outline-none focus:ring-2 dark:bg-zinc-950/80 dark:text-zinc-100 dark:placeholder:text-zinc-500',
          hasError
            ? 'border-rose-500 focus:ring-rose-500/30'
            : 'border-zinc-200 hover:border-zinc-300 focus:border-blue-500 focus:ring-blue-500/20 dark:border-zinc-800 dark:hover:border-zinc-700 dark:focus:border-blue-400',
          className
        )}
        {...props}
      />
    );
  }
);
Input.displayName = 'Input';

'use client';

import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { cn } from '@mock/utils';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  description,
  children,
  className,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/65 p-4 backdrop-blur-sm"
    >
      <div
        className={cn(
          'w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900',
          className
        )}
      >
        <div className="mb-4 flex items-start justify-between gap-4 border-b border-zinc-100 pb-3.5 dark:border-zinc-800/80">
          <div>
            <h2 id="modal-title" className="text-base font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              {title}
            </h2>
            {description && (
              <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{description}</p>
            )}
          </div>
          <button
            type="button"
            suppressHydrationWarning
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

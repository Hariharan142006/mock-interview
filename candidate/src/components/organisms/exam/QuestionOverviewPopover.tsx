'use client';

import React, { useEffect, useRef } from 'react';
import { Bookmark, X } from 'lucide-react';
import { AttemptAnswerDTO } from '@mock/types';
import { cn } from '@mock/utils';
import { getQuestionTileStatus } from '@/hooks/useSubmittedQuestions';

export interface QuestionOverviewPopoverProps {
  open: boolean;
  onClose: () => void;
  total: number;
  currentIndex: number;
  answers: AttemptAnswerDTO[];
  submittedIndices: Set<number>;
  onSelect: (index: number) => void;
}

export const QuestionOverviewPopover: React.FC<QuestionOverviewPopoverProps> = ({
  open,
  onClose,
  total,
  currentIndex,
  answers,
  submittedIndices,
  onSelect,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open, onClose]);

  if (!open) return null;

  let completedCount = 0;
  let notSubmittedCount = 0;
  let notAnsweredCount = 0;

  for (let i = 0; i < total; i += 1) {
    const status = getQuestionTileStatus(answers[i], i, submittedIndices);
    if (status === 'submitted') completedCount += 1;
    else if (status === 'not_submitted') notSubmittedCount += 1;
    else notAnsweredCount += 1;
  }

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Question's Overview"
      className="fixed left-1/2 top-16 z-50 w-[min(94vw,470px)] -translate-x-1/2 rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.22)] dark:border-zinc-800 dark:bg-zinc-900 md:absolute md:left-1/2 md:top-11 md:-translate-x-1/2"
    >
      <div className="mb-3.5 flex items-center justify-between">
        <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
          Question&apos;s Overview
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close question overview"
          className="rounded-lg p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="max-h-72 overflow-y-auto pr-1">
        <div className="grid grid-cols-7 gap-2 sm:grid-cols-10">
          {Array.from({ length: total }).map((_, idx) => {
            const ans = answers[idx];
            const isCurrent = idx === currentIndex;
            const status = getQuestionTileStatus(ans, idx, submittedIndices);
            const isMarked = Boolean(ans?.markedForReview);

            return (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  onSelect(idx);
                  onClose();
                }}
                aria-label={`Jump to question ${idx + 1}`}
                className={cn(
                  'relative flex h-8 w-full items-center justify-center rounded-md text-xs font-semibold transition-all',
                  isCurrent
                    ? 'bg-zinc-900 text-white ring-2 ring-zinc-900/20 dark:bg-white dark:text-zinc-950'
                    : status === 'submitted'
                      ? 'bg-[#00B36B] text-white hover:bg-[#00995b]'
                      : status === 'not_submitted'
                        ? 'bg-[#E54D1F] text-white hover:bg-[#cc4117]'
                        : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                )}
              >
                {idx + 1}
                {isMarked && (
                  <Bookmark
                    aria-hidden="true"
                    className="absolute -right-1 -top-1 h-2.5 w-2.5 fill-amber-400 text-amber-500"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-zinc-100 pt-3.5 text-xs font-medium text-zinc-600 dark:border-zinc-800 dark:text-zinc-300">
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-[3px] bg-[#00B36B]" />
          <span>Completed: {completedCount}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-[3px] bg-[#E54D1F]" />
          <span>Not Submitted: {notSubmittedCount}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-[3px] bg-zinc-200 dark:bg-zinc-700" />
          <span>Not Answered: {notAnsweredCount}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-[3px] bg-zinc-900 dark:bg-white" />
          <span>Current</span>
        </div>
      </div>
    </div>
  );
};

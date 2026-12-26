'use client';

import React from 'react';
import { AttemptAnswerDTO } from '@mock/types';
import { cn } from '@mock/utils';

export function isAttemptAnswerCompleted(ans?: AttemptAnswerDTO): boolean {
  if (!ans) return false;
  if (ans.selectedOptionIndex !== undefined && ans.selectedOptionIndex !== null) return true;
  if (ans.textAnswer && ans.textAnswer.trim().length > 0) return true;
  if (ans.audioAssetId) return true;
  if (
    ans.subAnswers &&
    Object.values(ans.subAnswers).some((val) => String(val).trim().length > 0)
  ) {
    return true;
  }
  return false;
}

export interface QuestionPaletteProps {
  total: number;
  currentIndex: number;
  answers: AttemptAnswerDTO[];
  onSelect: (index: number) => void;
}

export const QuestionPalette: React.FC<QuestionPaletteProps> = ({
  total,
  currentIndex,
  answers,
  onSelect,
}) => {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-5 gap-2">
        {Array.from({ length: total }).map((_, idx) => {
          const ans = answers[idx];
          const isAnswered = isAttemptAnswerCompleted(ans);
          const isMarked = Boolean(ans?.markedForReview);
          const isVisited = Boolean(ans?.visited);
          const isCurrent = idx === currentIndex;

          return (
            <button
              key={idx}
              type="button"
              onClick={() => onSelect(idx)}
              aria-label={`Question ${idx + 1}`}
              className={cn(
                'flex h-9 w-full items-center justify-center rounded-xl border text-xs font-bold transition-all',
                isCurrent &&
                  'ring-2 ring-blue-500 ring-offset-1 dark:ring-offset-zinc-950',
                isMarked
                  ? 'border-amber-400 bg-amber-100/90 text-amber-900 dark:border-amber-600 dark:bg-amber-950/70 dark:text-amber-200'
                  : isAnswered
                    ? 'border-emerald-500 bg-emerald-100/90 text-emerald-900 dark:border-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-200'
                    : isVisited
                      ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
              )}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-2 text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
          Answered
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
          Marked
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
          Not Answered
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full border border-zinc-400 bg-white dark:border-zinc-600 dark:bg-zinc-800" />
          Not Visited
        </div>
      </div>
    </div>
  );
};

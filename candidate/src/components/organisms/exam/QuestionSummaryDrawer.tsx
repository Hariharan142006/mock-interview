'use client';

import React, { useEffect } from 'react';
import { ArrowLeft, Bookmark, X } from 'lucide-react';
import { AttemptAnswerDTO } from '@mock/types';
import { Button } from '@mock/ui';
import { cn } from '@mock/utils';
import { getQuestionTileStatus } from '@/hooks/useSubmittedQuestions';

export function formatTimeLeftHms(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')} : ${String(mins).padStart(2, '0')} : ${String(secs).padStart(2, '0')}`;
}

export interface QuestionSummaryDrawerProps {
  open: boolean;
  onClose: () => void;
  total: number;
  answers: AttemptAnswerDTO[];
  submittedIndices: Set<number>;
  remainingSeconds: number;
  onJumpToQuestion: (index: number) => void;
  onConfirmFinish: () => void;
  submitting: boolean;
  backLabel?: string;
  onBackToRounds?: () => void;
}

export const QuestionSummaryDrawer: React.FC<QuestionSummaryDrawerProps> = ({
  open,
  onClose,
  total,
  answers,
  submittedIndices,
  remainingSeconds,
  onJumpToQuestion,
  onConfirmFinish,
  submitting,
  backLabel,
  onBackToRounds,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  let submittedCount = 0;
  let notSubmittedCount = 0;
  let skippedCount = 0;

  for (let i = 0; i < total; i += 1) {
    const status = getQuestionTileStatus(answers[i], i, submittedIndices);
    if (status === 'submitted') submittedCount += 1;
    else if (status === 'not_submitted') notSubmittedCount += 1;
    else skippedCount += 1;
  }

  // Donut chart SVG geometry
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const safeTotal = Math.max(1, total);
  const submittedLen = (submittedCount / safeTotal) * circumference;
  const notSubmittedLen = (notSubmittedCount / safeTotal) * circumference;
  const isUrgent = remainingSeconds > 0 && remainingSeconds <= 120;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-zinc-950/45 backdrop-blur-[1px] transition-opacity"
      />

      {/* Slide-over panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Question Summary"
        className="relative z-10 flex h-full w-full max-w-[440px] flex-col border-l border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-950"
      >
        {/* Top Drawer Header */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
          <h2 className="text-base font-bold text-zinc-900 dark:text-white">
            Question Summary
          </h2>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Time Left:
            </span>
            <span
              className={cn(
                'rounded-md border px-2.5 py-1 font-mono text-xs font-bold tabular-nums',
                isUrgent
                  ? 'animate-pulse border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-300'
                  : 'border-[#CFE2FF] bg-[#EAF3FF] text-[#005EB8] dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-300'
              )}
            >
              {formatTimeLeftHms(remainingSeconds)}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close summary"
              className="ml-1 rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Summary Body */}
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* SVG Donut Chart */}
          <div className="flex flex-col items-center">
            <div className="relative flex h-40 w-40 items-center justify-center">
              <svg className="h-40 w-40 -rotate-90" viewBox="0 0 156 156">
                {/* Base Skipped Ring */}
                <circle
                  cx="78"
                  cy="78"
                  r={radius}
                  fill="transparent"
                  stroke="currentColor"
                  strokeWidth="22"
                  className="text-zinc-200/80 dark:text-zinc-800"
                />
                {/* Answered & Submitted Green Arc */}
                {submittedCount > 0 && (
                  <circle
                    cx="78"
                    cy="78"
                    r={radius}
                    fill="transparent"
                    stroke="#00B36B"
                    strokeWidth="22"
                    strokeDasharray={`${submittedLen} ${circumference}`}
                    strokeDashoffset={0}
                  />
                )}
                {/* Answered but not Submitted Orange-Red Arc */}
                {notSubmittedCount > 0 && (
                  <circle
                    cx="78"
                    cy="78"
                    r={radius}
                    fill="transparent"
                    stroke="#E54D1F"
                    strokeWidth="22"
                    strokeDasharray={`${notSubmittedLen} ${circumference}`}
                    strokeDashoffset={-submittedLen}
                  />
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-extrabold tracking-tight text-zinc-900 dark:text-white">
                  {total}
                </span>
                <span className="text-[11px] font-medium leading-tight text-zinc-500 dark:text-zinc-400">
                  Total
                  <br />
                  Questions
                </span>
              </div>
            </div>

            {/* Centered Legend */}
            <div className="mt-4 space-y-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <div className="flex items-center gap-2.5">
                <span className="h-3.5 w-3.5 rounded-[3px] bg-[#00B36B]" />
                <span>
                  Answered &amp; Submitted: <strong>{submittedCount}</strong>
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="h-3.5 w-3.5 rounded-[3px] bg-[#E54D1F]" />
                <span>
                  Answered but not Submitted: <strong>{notSubmittedCount}</strong>
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="h-3.5 w-3.5 rounded-[3px] bg-zinc-200 dark:bg-zinc-700" />
                <span>
                  Skipped: <strong>{skippedCount}</strong>
                </span>
              </div>
            </div>
          </div>

          {/* Status of Questions Grid */}
          <div className="space-y-3 border-t border-zinc-100 pt-5 dark:border-zinc-800">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
                Status of Questions
              </h3>
              <span className="text-[11px] text-zinc-500">Click any number to review</span>
            </div>

            <div className="grid grid-cols-7 gap-2 sm:grid-cols-10">
              {Array.from({ length: total }).map((_, idx) => {
                const ans = answers[idx];
                const status = getQuestionTileStatus(ans, idx, submittedIndices);
                const isMarked = Boolean(ans?.markedForReview);

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      onJumpToQuestion(idx);
                      onClose();
                    }}
                    className={cn(
                      'relative flex h-8 w-full items-center justify-center rounded-md text-xs font-semibold transition-all',
                      status === 'submitted'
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

          {notSubmittedCount > 0 && (
            <div className="rounded-xl border border-orange-200 bg-orange-50/70 p-3 text-xs text-orange-800 dark:border-orange-900/60 dark:bg-orange-950/30 dark:text-orange-200">
              Note: Answers marked orange have been autosaved, so they will still be graded when you finish.
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 bg-white px-6 py-4 dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Close
            </Button>
            {backLabel && onBackToRounds && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  onClose();
                  onBackToRounds();
                }}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {backLabel}
              </Button>
            )}
          </div>

          <Button
            type="button"
            loading={submitting}
            onClick={onConfirmFinish}
            className="bg-[#E54D1F] px-5 text-white hover:bg-[#cc4117] focus-visible:ring-orange-500 dark:bg-[#E54D1F] dark:hover:bg-[#cc4117]"
          >
            Finish
          </Button>
        </div>
      </aside>
    </div>
  );
};

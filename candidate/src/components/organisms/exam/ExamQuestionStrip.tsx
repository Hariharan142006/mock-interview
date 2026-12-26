'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  Bug,
  CheckCircle2,
  Code2,
  Headphones,
  HelpCircle,
  LayoutGrid,
  Mic,
  PenLine,
  X,
} from 'lucide-react';
import { AttemptAnswerDTO, QuestionSubType, SanitizedQuestionDTO } from '@mock/types';
import { Button } from '@mock/ui';
import { cn } from '@mock/utils';
import { isAttemptAnswerCompleted, QuestionPalette } from './QuestionPalette';

function getQuestionTypeMeta(subType: QuestionSubType): {
  label: string;
  icon: React.ReactNode;
} {
  switch (subType) {
    case QuestionSubType.LISTENING:
      return { label: 'Listen', icon: <Headphones className="h-3.5 w-3.5 text-blue-500" /> };
    case QuestionSubType.READING:
      return { label: 'Read', icon: <BookOpen className="h-3.5 w-3.5 text-teal-500" /> };
    case QuestionSubType.SPEAKING:
      return { label: 'Speak', icon: <Mic className="h-3.5 w-3.5 text-rose-500" /> };
    case QuestionSubType.WRITING:
      return { label: 'Write', icon: <PenLine className="h-3.5 w-3.5 text-amber-500" /> };
    case QuestionSubType.CODING:
      return { label: 'Code', icon: <Code2 className="h-3.5 w-3.5 text-blue-500" /> };
    case QuestionSubType.DEBUGGING:
      return { label: 'Debug', icon: <Bug className="h-3.5 w-3.5 text-amber-500" /> };
    case QuestionSubType.AI_CODING:
      return { label: 'AI Code', icon: <Bot className="h-3.5 w-3.5 text-indigo-500" /> };
    default:
      return { label: 'MCQ', icon: <HelpCircle className="h-3.5 w-3.5 text-indigo-500" /> };
  }
}

export interface ExamQuestionStripProps {
  questions: SanitizedQuestionDTO[];
  answers: AttemptAnswerDTO[];
  currentIndex: number;
  onSelect: (index: number) => void;
  sections?: string[];
  activeSection?: string;
  onSelectSection?: (sec: string) => void;
  backLabel: string;
  onBackToRounds: () => void;
  submitLabel: string;
  onSubmit: () => void;
  submitting: boolean;
}

export const ExamQuestionStrip: React.FC<ExamQuestionStripProps> = ({
  questions,
  answers,
  currentIndex,
  onSelect,
  sections = [],
  activeSection = 'ALL',
  onSelectSection,
  backLabel,
  onBackToRounds,
  submitLabel,
  onSubmit,
  submitting,
}) => {
  const [paletteOpen, setPaletteOpen] = useState(false);

  return (
    <div className="relative flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-zinc-200/90 bg-white/95 px-3.5 py-2.5 shadow-2xs backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-900/90">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        {sections.length > 0 && onSelectSection && (
          <div className="flex items-center gap-1 border-r border-zinc-200 pr-2.5 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => onSelectSection('ALL')}
              className={cn(
                'rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors',
                activeSection === 'ALL'
                  ? 'bg-emerald-600 text-white'
                  : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800'
              )}
            >
              All
            </button>
            {sections.map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => onSelectSection(sec)}
                className={cn(
                  'rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors',
                  activeSection === sec
                    ? 'bg-emerald-600 text-white'
                    : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800'
                )}
              >
                {sec}
              </button>
            ))}
          </div>
        )}

        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-0.5">
          {questions.map((q, idx) => {
            const ans = answers[idx];
            const isAnswered = isAttemptAnswerCompleted(ans);
            const isMarked = Boolean(ans?.markedForReview);
            const isCurrent = idx === currentIndex;
            const meta = getQuestionTypeMeta(q.subType);

            return (
              <button
                key={q.id}
                type="button"
                onClick={() => onSelect(idx)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-all',
                  isCurrent
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-800 ring-1 ring-emerald-500/40 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-200'
                    : isMarked
                      ? 'border-amber-300 bg-amber-50/70 text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300'
                      : isAnswered
                        ? 'border-emerald-200 bg-emerald-50/40 text-zinc-800 dark:border-emerald-900 dark:bg-zinc-900 dark:text-zinc-200'
                        : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800'
                )}
              >
                <span
                  className={cn(
                    'h-2 w-2 rounded-full',
                    isMarked
                      ? 'bg-amber-500'
                      : isAnswered
                        ? 'bg-emerald-500'
                        : ans?.visited
                          ? 'bg-rose-400'
                          : 'bg-zinc-400'
                  )}
                />
                {meta.icon}
                <span>Q{idx + 1}</span>
                <span className="hidden text-[10px] opacity-65 sm:inline">{meta.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setPaletteOpen((o) => !o)}
          className="text-xs"
        >
          <LayoutGrid className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Palette</span>
          <span className="font-mono text-[11px] opacity-75">
            {currentIndex + 1}/{questions.length}
          </span>
        </Button>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onBackToRounds}
          className="hidden text-xs md:inline-flex"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {backLabel}
        </Button>

        <Button
          type="button"
          size="sm"
          variant="secondary"
          loading={submitting}
          onClick={onSubmit}
          className="text-xs font-semibold"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          {submitLabel}
        </Button>
      </div>

      {paletteOpen && (
        <div className="absolute right-3 top-14 z-40 w-80 rounded-2xl border border-zinc-200 bg-white p-4 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
              Question Overview
            </h3>
            <button
              type="button"
              aria-label="Close question overview"
              onClick={() => setPaletteOpen(false)}
              className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <QuestionPalette
            total={questions.length}
            currentIndex={currentIndex}
            answers={answers}
            onSelect={(idx) => {
              onSelect(idx);
              setPaletteOpen(false);
            }}
          />
          <div className="mt-3 flex gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="flex-1 text-xs"
              onClick={() => {
                setPaletteOpen(false);
                onBackToRounds();
              }}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {backLabel}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

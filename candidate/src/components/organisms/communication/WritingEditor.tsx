'use client';

import React from 'react';
import { PenLine } from 'lucide-react';
import { SanitizedQuestionDTO } from '@mock/types';
import { Badge, Card } from '@mock/ui';

export const WritingEditor: React.FC<{
  question: SanitizedQuestionDTO;
  text: string;
  onChange: (value: string) => void;
  borderless?: boolean;
}> = ({ question, text, onChange, borderless = false }) => {
  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
  const charCount = text.length;
  const minW = question.wordLimitMin ?? 0;
  const maxW = question.wordLimitMax ?? 500;
  const inRange = wordCount >= minW && wordCount <= maxW;
  const progressPct = maxW > 0 ? Math.min(100, Math.round((wordCount / maxW) * 100)) : 0;

  return (
    <Card className={borderless ? 'rounded-none border-0 p-0 shadow-none' : 'overflow-hidden p-0'}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-50 px-5 py-3 dark:border-zinc-800 dark:bg-zinc-900/95">
        <div className="flex items-center gap-2">
          <PenLine className="h-4 w-4 text-amber-500" />
          <span className="text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-200">
            Written Response Editor
          </span>
          <span className="hidden text-xs text-zinc-500 sm:inline">
            · Target: {minW}–{maxW} words (queued for faculty rubric scoring)
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Badge tone={inRange ? 'success' : 'warning'} className="font-mono">
            {wordCount} / {maxW} words
          </Badge>
          <Badge tone="neutral" className="font-mono text-[11px]">
            {charCount} chars
          </Badge>
        </div>
      </div>

      <div className="h-1 w-full bg-zinc-100 dark:bg-zinc-900">
        <div
          className={`h-full transition-all duration-150 ${
            wordCount > maxW
              ? 'bg-rose-500'
              : inRange
                ? 'bg-emerald-500'
                : 'bg-amber-500'
          }`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="p-4 sm:p-5">
        <textarea
          rows={14}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Compose a clear, well-structured email, essay, or letter here..."
          className="w-full rounded-xl border border-zinc-200 bg-zinc-50/40 p-4 text-[15px] leading-7 text-zinc-900 placeholder:text-zinc-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-100 dark:focus:bg-zinc-950"
        />
      </div>
    </Card>
  );
};

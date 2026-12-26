'use client';

import React from 'react';
import { BookOpen, CheckCircle2 } from 'lucide-react';
import { SanitizedQuestionDTO } from '@mock/types';
import { Badge, Card, Input } from '@mock/ui';
import { cn } from '@mock/utils';

export const ReadingPassagePane: React.FC<{
  question: SanitizedQuestionDTO;
  subAnswers: Record<string, string>;
  onSubAnswerChange: (subId: string, value: string) => void;
  renderPart?: 'all' | 'passage' | 'questions';
}> = ({ question, subAnswers, onSubAnswerChange, renderPart = 'all' }) => {
  const passageText = question.passage || question.prompt;
  const wordCount = passageText.trim() ? passageText.trim().split(/\s+/).length : 0;

  const passageNode = (
    <Card className="flex min-h-0 flex-col overflow-hidden p-0">
      <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50 px-5 py-3 dark:border-zinc-800 dark:bg-zinc-900/95">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-teal-600 dark:text-teal-400" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-200">
            Reading Passage
          </h3>
        </div>
        <Badge tone="neutral" className="font-mono text-[11px]">
          {wordCount} words
        </Badge>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
        <p className="whitespace-pre-wrap text-[15px] leading-7 text-zinc-800 dark:text-zinc-200">
          {passageText}
        </p>
      </div>
    </Card>
  );

  const questionsNode = (
    <div className="space-y-3.5">
      {(question.subQuestions ?? []).map((sq, idx) => {
        const answered = Boolean((subAnswers[sq.id] ?? '').trim());
        return (
          <Card key={sq.id} className="space-y-3 p-4">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-semibold leading-relaxed text-zinc-900 dark:text-white">
                <span className="mr-1.5 font-mono text-teal-600 dark:text-teal-400">
                  Q{idx + 1}.
                </span>
                {sq.prompt}
              </p>
              <div className="flex shrink-0 items-center gap-1.5">
                {answered && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
                <Badge tone="neutral" className="font-mono text-[11px]">
                  {sq.marks} marks
                </Badge>
              </div>
            </div>

            {sq.questionKind === 'FILL_BLANK' ? (
              <Input
                placeholder="Type your answer..."
                value={subAnswers[sq.id] ?? ''}
                onChange={(e) => onSubAnswerChange(sq.id, e.target.value)}
              />
            ) : (
              <div className="space-y-2">
                {(sq.options ?? (sq.questionKind === 'TRUE_FALSE' ? ['True', 'False'] : [])).map(
                  (opt, oIdx) => {
                    const checked = (subAnswers[sq.id] ?? '') === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => onSubAnswerChange(sq.id, opt)}
                        className={cn(
                          'flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-all',
                          checked
                            ? 'border-blue-600 bg-blue-50/70 text-blue-950 ring-1 ring-blue-600 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-100'
                            : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900'
                        )}
                      >
                        <span
                          className={cn(
                            'flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2',
                            checked
                              ? 'border-blue-600 bg-blue-600'
                              : 'border-zinc-400 dark:border-zinc-600'
                          )}
                        >
                          {checked && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                        </span>
                        <span className="font-mono text-xs text-zinc-400">
                          {String.fromCharCode(65 + oIdx)}.
                        </span>
                        <span>{opt}</span>
                      </button>
                    );
                  }
                )}
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );

  if (renderPart === 'passage') return passageNode;
  if (renderPart === 'questions') return questionsNode;

  return (
    <div className="grid gap-4 lg:h-[calc(100vh-16rem)] lg:min-h-[480px] lg:grid-cols-12">
      <div className="min-h-0 lg:col-span-6">{passageNode}</div>
      <div className="min-h-0 overflow-y-auto pr-1 lg:col-span-6">{questionsNode}</div>
    </div>
  );
};

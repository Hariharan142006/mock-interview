'use client';

import React from 'react';
import { Plus, X } from 'lucide-react';
import { SubQuestionDTO } from '@mock/types';
import { Button, Input, Select } from '@mock/ui';

export const SubQuestionsBuilder: React.FC<{
  subQuestions: SubQuestionDTO[];
  onChange: React.Dispatch<React.SetStateAction<SubQuestionDTO[]>>;
}> = ({ subQuestions, onChange }) => {
  const addSubQuestion = () => {
    onChange((prev) => [
      ...prev,
      {
        id: `sq-${prev.length + 1}-${Date.now().toString().slice(-3)}`,
        prompt: '',
        questionKind: 'MCQ',
        options: ['Option A', 'Option B', 'Option C', 'Option D'],
        correctAnswer: 'Option A',
        marks: 2,
      },
    ]);
  };

  const updateAt = (idx: number, updater: (sq: SubQuestionDTO) => SubQuestionDTO) => {
    onChange((prev) => prev.map((item, i) => (i === idx ? updater(item) : item)));
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between pt-1">
        <p className="text-xs font-bold text-zinc-900 dark:text-white">
          Comprehension Questions ({subQuestions.length})
        </p>
        <Button type="button" size="sm" variant="outline" onClick={addSubQuestion}>
          <Plus className="h-3.5 w-3.5" />
          Add Sub-Question
        </Button>
      </div>

      <div className="space-y-2.5">
        {subQuestions.map((sq, idx) => {
          const cleanOptions = (sq.options ?? []).map((o) => o.trim()).filter(Boolean);
          return (
            <div
              key={sq.id || idx}
              className="space-y-2.5 rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-teal-600 dark:text-teal-400">
                  Question #{idx + 1}
                </span>
                <div className="flex items-center gap-2">
                  <Select
                    value={sq.questionKind}
                    onChange={(e) => {
                      const kind = e.target.value as SubQuestionDTO['questionKind'];
                      updateAt(idx, (item) => {
                        const defaultOpts = item.options?.length
                          ? item.options
                          : ['Option A', 'Option B', 'Option C'];
                        return {
                          ...item,
                          questionKind: kind,
                          options:
                            kind === 'TRUE_FALSE'
                              ? ['True', 'False']
                              : kind === 'MCQ'
                                ? defaultOpts
                                : undefined,
                          correctAnswer:
                            kind === 'TRUE_FALSE'
                              ? 'True'
                              : kind === 'MCQ'
                                ? defaultOpts[0] ?? ''
                                : '',
                        };
                      });
                    }}
                    className="w-36 text-xs"
                  >
                    <option value="MCQ">MCQ</option>
                    <option value="TRUE_FALSE">True / False</option>
                    <option value="FILL_BLANK">Fill Blank</option>
                  </Select>
                  {subQuestions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onChange((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label={`Remove sub-question ${idx + 1}`}
                      className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <Input
                placeholder="Question prompt..."
                value={sq.prompt}
                onChange={(e) => updateAt(idx, (item) => ({ ...item, prompt: e.target.value }))}
              />

              {sq.questionKind === 'MCQ' && (
                <div className="space-y-1.5 rounded-lg border border-zinc-100 bg-zinc-50/70 p-2.5 dark:border-zinc-800 dark:bg-zinc-950/50">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-zinc-500">Options</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateAt(idx, (item) => ({
                          ...item,
                          options: [
                            ...(item.options ?? []),
                            `Option ${(item.options?.length ?? 0) + 1}`,
                          ],
                        }))
                      }
                      className="text-[11px] font-semibold text-teal-600 hover:underline dark:text-teal-400"
                    >
                      + Add Option
                    </button>
                  </div>
                  {(sq.options ?? []).map((opt, optIdx) => (
                    <div key={optIdx} className="flex items-center gap-2">
                      <Input
                        placeholder={`Option ${optIdx + 1}`}
                        value={opt}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          updateAt(idx, (item) => {
                            const nextOpts = (item.options ?? []).map((o, j) =>
                              j === optIdx ? nextVal : o
                            );
                            const wasSelected = item.correctAnswer === opt;
                            return {
                              ...item,
                              options: nextOpts,
                              correctAnswer: wasSelected ? nextVal : item.correctAnswer,
                            };
                          });
                        }}
                      />
                      {(sq.options ?? []).length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            updateAt(idx, (item) => {
                              const nextOpts = (item.options ?? []).filter((_, j) => j !== optIdx);
                              const stillExists = nextOpts.includes(item.correctAnswer);
                              return {
                                ...item,
                                options: nextOpts,
                                correctAnswer: stillExists ? item.correctAnswer : nextOpts[0] ?? '',
                              };
                            })
                          }
                          aria-label="Remove option"
                          className="rounded p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-950/40"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="grid items-center gap-2 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Correct Answer
                  </span>
                  {sq.questionKind === 'MCQ' ? (
                    <Select
                      aria-label="Correct option"
                      value={sq.correctAnswer}
                      onChange={(e) =>
                        updateAt(idx, (item) => ({ ...item, correctAnswer: e.target.value }))
                      }
                    >
                      {cleanOptions.length === 0 ? (
                        <option value="">Add options above</option>
                      ) : (
                        cleanOptions.map((opt, optIdx) => (
                          <option key={`${opt}-${optIdx}`} value={opt}>
                            {opt}
                          </option>
                        ))
                      )}
                    </Select>
                  ) : sq.questionKind === 'TRUE_FALSE' ? (
                    <Select
                      aria-label="Correct boolean answer"
                      value={sq.correctAnswer === 'False' ? 'False' : 'True'}
                      onChange={(e) =>
                        updateAt(idx, (item) => ({ ...item, correctAnswer: e.target.value }))
                      }
                    >
                      <option value="True">True</option>
                      <option value="False">False</option>
                    </Select>
                  ) : (
                    <Input
                      placeholder="Accepted answer (case-insensitive)"
                      value={sq.correctAnswer}
                      onChange={(e) =>
                        updateAt(idx, (item) => ({ ...item, correctAnswer: e.target.value }))
                      }
                    />
                  )}
                </div>
                <div>
                  <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Marks
                  </span>
                  <Input
                    type="number"
                    min={1}
                    placeholder="2"
                    value={String(sq.marks)}
                    onChange={(e) =>
                      updateAt(idx, (item) => ({
                        ...item,
                        marks: Number(e.target.value) || 1,
                      }))
                    }
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

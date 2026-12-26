'use client';

import React from 'react';
import { Plus, X } from 'lucide-react';
import { TestCaseDTO } from '@mock/types';
import { Button, FormField, Input } from '@mock/ui';

export const TestCasesBuilder: React.FC<{
  constraints: string;
  onConstraintsChange: (val: string) => void;
  timeLimitMs: string;
  onTimeLimitMsChange: (val: string) => void;
  memoryLimitMb: string;
  onMemoryLimitMbChange: (val: string) => void;
  complexityNotes: string;
  onComplexityNotesChange: (val: string) => void;
  sampleCases: TestCaseDTO[];
  onSampleCasesChange: React.Dispatch<React.SetStateAction<TestCaseDTO[]>>;
  hiddenCases: TestCaseDTO[];
  onHiddenCasesChange: React.Dispatch<React.SetStateAction<TestCaseDTO[]>>;
}> = ({
  constraints,
  onConstraintsChange,
  timeLimitMs,
  onTimeLimitMsChange,
  memoryLimitMb,
  onMemoryLimitMbChange,
  complexityNotes,
  onComplexityNotesChange,
  sampleCases,
  onSampleCasesChange,
  hiddenCases,
  onHiddenCasesChange,
}) => {
  return (
    <div className="space-y-3 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
      <div className="grid gap-3 sm:grid-cols-3">
        <FormField label="Constraints" htmlFor="q-cons">
          <Input
            id="q-cons"
            placeholder="1 <= N <= 10^5"
            value={constraints}
            onChange={(e) => onConstraintsChange(e.target.value)}
          />
        </FormField>
        <FormField label="Time Limit (ms)" htmlFor="q-tlim">
          <Input
            id="q-tlim"
            type="number"
            min={200}
            max={15000}
            value={timeLimitMs}
            onChange={(e) => onTimeLimitMsChange(e.target.value)}
          />
        </FormField>
        <FormField label="Memory Limit (MB)" htmlFor="q-mlim">
          <Input
            id="q-mlim"
            type="number"
            min={32}
            max={1024}
            value={memoryLimitMb}
            onChange={(e) => onMemoryLimitMbChange(e.target.value)}
          />
        </FormField>
      </div>

      {/* Sample Cases */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold text-zinc-900 dark:text-white">
            Sample Test Cases ({sampleCases.length})
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              onSampleCasesChange((prev) => [
                ...prev,
                { input: '', expectedOutput: '', isHidden: false },
              ])
            }
          >
            <Plus className="h-3.5 w-3.5" />
            Add Sample
          </Button>
        </div>
        {sampleCases.map((tc, idx) => (
          <div key={idx} className="grid grid-cols-11 items-start gap-2">
            <div className="col-span-5">
              <textarea
                rows={2}
                placeholder="Sample stdin (supports multi-line)"
                value={tc.input}
                onChange={(e) =>
                  onSampleCasesChange((prev) =>
                    prev.map((c, i) => (i === idx ? { ...c, input: e.target.value } : c))
                  )
                }
                className="w-full rounded-xl border border-zinc-200 bg-white p-2 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>
            <div className="col-span-5">
              <textarea
                rows={2}
                placeholder="Expected stdout"
                value={tc.expectedOutput}
                onChange={(e) =>
                  onSampleCasesChange((prev) =>
                    prev.map((c, i) =>
                      i === idx ? { ...c, expectedOutput: e.target.value } : c
                    )
                  )
                }
                className="w-full rounded-xl border border-zinc-200 bg-white p-2 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>
            <button
              type="button"
              onClick={() => onSampleCasesChange((prev) => prev.filter((_, i) => i !== idx))}
              aria-label="Remove sample test case"
              className="mt-1 inline-flex justify-center rounded-lg p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>

      {/* Hidden Cases */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold text-zinc-900 dark:text-white">
            Hidden Grading Test Cases ({hiddenCases.length})
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              onHiddenCasesChange((prev) => [
                ...prev,
                { input: '', expectedOutput: '', isHidden: true },
              ])
            }
          >
            <Plus className="h-3.5 w-3.5" />
            Add Hidden
          </Button>
        </div>
        {hiddenCases.map((tc, idx) => (
          <div key={idx} className="grid grid-cols-11 items-start gap-2">
            <div className="col-span-5">
              <textarea
                rows={2}
                placeholder="Hidden stdin (supports multi-line)"
                value={tc.input}
                onChange={(e) =>
                  onHiddenCasesChange((prev) =>
                    prev.map((c, i) => (i === idx ? { ...c, input: e.target.value } : c))
                  )
                }
                className="w-full rounded-xl border border-zinc-200 bg-white p-2 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>
            <div className="col-span-5">
              <textarea
                rows={2}
                placeholder="Expected stdout"
                value={tc.expectedOutput}
                onChange={(e) =>
                  onHiddenCasesChange((prev) =>
                    prev.map((c, i) =>
                      i === idx ? { ...c, expectedOutput: e.target.value } : c
                    )
                  )
                }
                className="w-full rounded-xl border border-zinc-200 bg-white p-2 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>
            <button
              type="button"
              onClick={() => onHiddenCasesChange((prev) => prev.filter((_, i) => i !== idx))}
              aria-label="Remove hidden test case"
              className="mt-1 inline-flex justify-center rounded-lg p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>

      <FormField label="Complexity Notes (Optional)" htmlFor="q-cnotes">
        <Input
          id="q-cnotes"
          placeholder="e.g. Optimal O(N) time and O(N) space using a hash map."
          value={complexityNotes}
          onChange={(e) => onComplexityNotesChange(e.target.value)}
        />
      </FormField>
    </div>
  );
};

'use client';

import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { DebugHintDTO, ProgrammingLanguage } from '@mock/types';
import { Button, FormField, Input, Select } from '@mock/ui';

const LANG_OPTIONS: Array<{ lang: ProgrammingLanguage; label: string; stub: string }> = [
  {
    lang: ProgrammingLanguage.PYTHON,
    label: 'Python 3',
    stub: 'def solve():\n    # Read from stdin and print result\n    pass\n\nif __name__ == "__main__":\n    solve()\n',
  },
  {
    lang: ProgrammingLanguage.JAVA,
    label: 'Java',
    stub: 'import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n    }\n}\n',
  },
  {
    lang: ProgrammingLanguage.CSHARP,
    label: 'C# (.NET)',
    stub: 'using System;\n\npublic class Program {\n    public static void Main(string[] args) {\n        // Read from Console.ReadLine()\n    }\n}\n',
  },
];

export const StarterCodeTabsEditor: React.FC<{
  starterCodeByLang: Partial<Record<ProgrammingLanguage, string>>;
  onChange: (next: Partial<Record<ProgrammingLanguage, string>>) => void;
}> = ({ starterCodeByLang, onChange }) => {
  const [activeLang, setActiveLang] = useState<ProgrammingLanguage>(ProgrammingLanguage.PYTHON);
  const currentMeta = LANG_OPTIONS.find((l) => l.lang === activeLang) ?? LANG_OPTIONS[0];
  const currentCode = starterCodeByLang[activeLang] ?? '';

  return (
    <div className="space-y-2.5 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-zinc-900 dark:text-white">
          Starter Code Templates by Language (Optional)
        </span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() =>
            onChange({
              ...starterCodeByLang,
              [activeLang]: currentMeta.stub,
            })
          }
        >
          Fill {currentMeta.label} Stub
        </Button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {LANG_OPTIONS.map((item) => {
          const isSelected = activeLang === item.lang;
          const hasCustom = Boolean(starterCodeByLang[item.lang]?.trim());
          return (
            <button
              key={item.lang}
              type="button"
              onClick={() => setActiveLang(item.lang)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                isSelected
                  ? 'border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900'
                  : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
              }`}
            >
              <span>{item.label}</span>
              {hasCustom && (
                <span
                  aria-label="Template configured"
                  className="h-1.5 w-1.5 rounded-full bg-emerald-500"
                />
              )}
            </button>
          );
        })}
      </div>

      <textarea
        rows={6}
        value={currentCode}
        onChange={(e) =>
          onChange({
            ...starterCodeByLang,
            [activeLang]: e.target.value,
          })
        }
        placeholder={`Optional ${currentMeta.label} starter code shown in Monaco editor...`}
        className="w-full rounded-xl border border-zinc-200 bg-white p-3 font-mono text-xs text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
      />
    </div>
  );
};

export const DebuggingCodeSection: React.FC<{
  language: ProgrammingLanguage;
  onLanguageChange: (lang: ProgrammingLanguage) => void;
  knownBugsCount: string;
  onKnownBugsCountChange: (val: string) => void;
  buggyCode: string;
  onBuggyCodeChange: (val: string) => void;
  fixedReferenceCode: string;
  onFixedReferenceCodeChange: (val: string) => void;
  hints: DebugHintDTO[];
  onHintsChange: React.Dispatch<React.SetStateAction<DebugHintDTO[]>>;
}> = ({
  language,
  onLanguageChange,
  knownBugsCount,
  onKnownBugsCountChange,
  buggyCode,
  onBuggyCodeChange,
  fixedReferenceCode,
  onFixedReferenceCodeChange,
  hints,
  onHintsChange,
}) => {
  return (
    <div className="space-y-3 rounded-xl border border-amber-200/80 bg-amber-50/40 p-4 dark:border-amber-900/50 dark:bg-amber-950/20">
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Locked Language" htmlFor="q-lang">
          <Select
            id="q-lang"
            value={language}
            onChange={(e) => onLanguageChange(e.target.value as ProgrammingLanguage)}
          >
            {Object.values(ProgrammingLanguage).map((l) => (
              <option key={l} value={l}>
                {l.toUpperCase()}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Known Bugs Count" htmlFor="q-bugs">
          <Input
            id="q-bugs"
            type="number"
            min={1}
            value={knownBugsCount}
            onChange={(e) => onKnownBugsCountChange(e.target.value)}
          />
        </FormField>
      </div>

      <FormField label="Initial Buggy Code" htmlFor="q-buggy" required>
        <textarea
          id="q-buggy"
          rows={5}
          value={buggyCode}
          onChange={(e) => onBuggyCodeChange(e.target.value)}
          placeholder="Paste buggy code for student to fix..."
          className="w-full rounded-xl border border-zinc-200 bg-white p-2.5 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-950"
        />
      </FormField>

      <FormField label="Fixed Reference Code (Optional)" htmlFor="q-fixed">
        <textarea
          id="q-fixed"
          rows={4}
          value={fixedReferenceCode}
          onChange={(e) => onFixedReferenceCodeChange(e.target.value)}
          placeholder="Reference fixed implementation (for diff view)..."
          className="w-full rounded-xl border border-zinc-200 bg-white p-2.5 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-950"
        />
      </FormField>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold">Progressive Hints (With Score Penalty)</p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onHintsChange((prev) => [...prev, { text: '', penalty: 2 }])}
          >
            <Plus className="h-3.5 w-3.5" />
            Add Hint
          </Button>
        </div>
        {hints.map((h, idx) => (
          <div key={idx} className="grid grid-cols-6 items-center gap-2">
            <div className="col-span-4">
              <Input
                placeholder={`Hint ${idx + 1} text...`}
                value={h.text}
                onChange={(e) =>
                  onHintsChange((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, text: e.target.value } : item))
                  )
                }
              />
            </div>
            <Input
              type="number"
              min={0}
              placeholder="Penalty"
              value={String(h.penalty)}
              onChange={(e) =>
                onHintsChange((prev) =>
                  prev.map((item, i) =>
                    i === idx ? { ...item, penalty: Number(e.target.value) || 0 } : item
                  )
                )
              }
            />
            <button
              type="button"
              onClick={() => onHintsChange((prev) => prev.filter((_, i) => i !== idx))}
              aria-label="Remove hint"
              className="inline-flex justify-center rounded-lg p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

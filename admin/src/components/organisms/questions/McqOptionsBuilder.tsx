'use client';

import React, { useEffect, useState } from 'react';
import { Check, ImageIcon, Plus, X } from 'lucide-react';
import { AptitudeSection, RoundType } from '@mock/types';
import { Button, FormField, Input, Select } from '@mock/ui';
import { MediaUploadField } from './MediaUploadField';

const TECH_TOPIC_CHIPS = ['DSA', 'DBMS', 'OS', 'CN', 'OOP', 'SQL', 'System Design'];

export const McqOptionsBuilder: React.FC<{
  roundType: RoundType;
  section: string;
  onSectionChange: (val: string) => void;
  options: string[];
  onOptionsChange: (next: string[]) => void;
  correctIndex: number;
  onCorrectIndexChange: (idx: number) => void;
  explanation: string;
  onExplanationChange: (val: string) => void;
  imageAssetId: string;
  onImageAssetIdChange: (assetId: string) => void;
}> = ({
  roundType,
  section,
  onSectionChange,
  options,
  onOptionsChange,
  correctIndex,
  onCorrectIndexChange,
  explanation,
  onExplanationChange,
  imageAssetId,
  onImageAssetIdChange,
}) => {
  const isAptitude = roundType === RoundType.APTITUDE;
  const isDI = isAptitude && section === AptitudeSection.DI;
  const [showOptionalImage, setShowOptionalImage] = useState(Boolean(imageAssetId));

  const showImageUploader = isDI || showOptionalImage || Boolean(imageAssetId);

  useEffect(() => {
    if (!imageAssetId) setShowOptionalImage(false);
  }, [imageAssetId, roundType]);

  return (
    <div className="space-y-3 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
      <FormField
        label={isAptitude ? 'Aptitude Section' : 'Technical Topic'}
        htmlFor="q-section"
      >
        {isAptitude ? (
          <Select
            id="q-section"
            value={section}
            onChange={(e) => onSectionChange(e.target.value)}
          >
            <option value={AptitudeSection.QUANT}>Quantitative Aptitude (QUANT)</option>
            <option value={AptitudeSection.LOGICAL}>Logical Reasoning (LOGICAL)</option>
            <option value={AptitudeSection.VERBAL}>Verbal Ability (VERBAL)</option>
            <option value={AptitudeSection.DI}>Data Interpretation (DI)</option>
          </Select>
        ) : (
          <div className="space-y-2">
            <Input
              id="q-section"
              placeholder="DSA, DBMS, OS, CN, OOP..."
              value={section}
              onChange={(e) => onSectionChange(e.target.value)}
            />
            <div className="flex flex-wrap gap-1.5">
              {TECH_TOPIC_CHIPS.map((chip) => {
                const active = section.toUpperCase() === chip.toUpperCase();
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => onSectionChange(chip)}
                    className={`rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'border-teal-600 bg-teal-600 text-white'
                        : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {chip}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </FormField>

      {showImageUploader ? (
        <MediaUploadField
          kind="image"
          category="PROMPT_IMAGE"
          label={
            isDI
              ? 'Data Interpretation Chart / Table Image'
              : 'Diagram / Code Image (Optional)'
          }
          helperText="Displayed above the question options"
          value={imageAssetId}
          onChange={(id) => {
            onImageAssetIdChange(id);
            if (!id && !isDI) setShowOptionalImage(false);
          }}
        />
      ) : (
        <button
          type="button"
          onClick={() => setShowOptionalImage(true)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-600 hover:underline dark:text-teal-400"
        >
          <ImageIcon className="h-3.5 w-3.5" />
          + Attach diagram or image (optional)
        </button>
      )}

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
            Answer Options (click A/B/C/D badge to mark correct) *
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              onOptionsChange([...options, `Option ${String.fromCharCode(65 + options.length)}`])
            }
          >
            <Plus className="h-3.5 w-3.5" />
            Add Option
          </Button>
        </div>

        <div className="space-y-2">
          {options.map((opt, idx) => {
            const isCorrect = correctIndex === idx;
            return (
              <div key={idx} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onCorrectIndexChange(idx)}
                  aria-label={`Mark option ${String.fromCharCode(65 + idx)} as correct`}
                  title="Mark as correct option"
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-xs font-bold transition-all ${
                    isCorrect
                      ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                      : 'border-zinc-200 bg-white text-zinc-500 hover:border-emerald-400 hover:text-emerald-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400'
                  }`}
                >
                  {isCorrect ? <Check className="h-4 w-4" /> : String.fromCharCode(65 + idx)}
                </button>
                <Input
                  placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                  value={opt}
                  onChange={(e) =>
                    onOptionsChange(options.map((item, i) => (i === idx ? e.target.value : item)))
                  }
                />
                {options.length > 2 && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = options.filter((_, i) => i !== idx);
                      onOptionsChange(next);
                      if (correctIndex === idx) {
                        onCorrectIndexChange(0);
                      } else if (correctIndex > idx) {
                        onCorrectIndexChange(correctIndex - 1);
                      }
                    }}
                    aria-label="Delete option"
                    className="rounded-lg p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <FormField label="Answer Explanation (Optional)" htmlFor="q-exp">
        <Input
          id="q-exp"
          placeholder="Shown to students in scorecard review..."
          value={explanation}
          onChange={(e) => onExplanationChange(e.target.value)}
        />
      </FormField>
    </div>
  );
};

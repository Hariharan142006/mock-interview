'use client';

import React from 'react';
import {
  ClipboardX,
  Lock,
  Maximize2,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
} from 'lucide-react';
import { AssessmentProctoringConfig } from '@mock/types';
import { Badge, FormField, Input, SegmentedControl } from '@mock/ui';
import { cn } from '@mock/utils';

type PolicyMode = 'inherit' | 'custom' | 'disabled';

export const DEFAULT_ASSESSMENT_PROCTORING: AssessmentProctoringConfig = {
  enabled: true,
  fullscreenRequired: true,
  blockCopyPaste: true,
  tabSwitchLimit: 3,
  maxViolations: 5,
  autoSubmitOnViolation: true,
  webcamSnapshotIntervalSec: 30,
  multiFaceDetection: false,
};

export interface AssessmentProctoringFormProps {
  value: AssessmentProctoringConfig | null;
  onChange: (next: AssessmentProctoringConfig | null) => void;
  compact?: boolean;
}

export const AssessmentProctoringForm: React.FC<AssessmentProctoringFormProps> = ({
  value,
  onChange,
  compact = false,
}) => {
  const mode: PolicyMode = !value ? 'inherit' : value.enabled ? 'custom' : 'disabled';

  const handleModeChange = (nextMode: PolicyMode) => {
    if (nextMode === 'inherit') {
      onChange(null);
      return;
    }
    if (nextMode === 'disabled') {
      onChange({
        ...(value ?? DEFAULT_ASSESSMENT_PROCTORING),
        enabled: false,
      });
      return;
    }
    onChange({
      ...(value ?? DEFAULT_ASSESSMENT_PROCTORING),
      enabled: true,
    });
  };

  const current = value ?? DEFAULT_ASSESSMENT_PROCTORING;

  const patch = (partial: Partial<AssessmentProctoringConfig>) => {
    onChange({
      ...current,
      enabled: true,
      ...partial,
    });
  };

  return (
    <div
      className={cn(
        'space-y-4 rounded-xl border border-zinc-200/90 bg-zinc-50/70 dark:border-zinc-800 dark:bg-zinc-950/60',
        compact ? 'p-3.5' : 'p-5'
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
              Proctoring Rules (This Assessment Only)
            </h3>
            <Badge
              tone={
                mode === 'custom' ? 'success' : mode === 'disabled' ? 'warning' : 'neutral'
              }
            >
              {mode === 'custom'
                ? 'Custom Enforced'
                : mode === 'disabled'
                  ? 'Disabled'
                  : 'Global Round Default'}
            </Badge>
          </div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Applies exclusively to candidates taking this assessment across its rounds without altering other assessments.
          </p>
        </div>

        <SegmentedControl<PolicyMode>
          value={mode}
          onChange={handleModeChange}
          options={[
            { value: 'custom', label: 'Custom Rules' },
            { value: 'inherit', label: 'Global Default' },
            { value: 'disabled', label: 'Disabled' },
          ]}
        />
      </div>

      {mode === 'inherit' && (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white/70 p-3.5 text-xs text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900/60 dark:text-zinc-300">
          Inherits global round-level settings configured under <strong>Operations → Proctoring</strong>. Switch to <strong>Custom Rules</strong> to enforce dedicated fullscreen, copy/paste, and violation limits for this assessment only.
        </div>
      )}

      {mode === 'disabled' && (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          <ShieldOff className="h-4 w-4 shrink-0" />
          <span>
            Proctoring checks (fullscreen lock, clipboard block, tab-switch &amp; violation auto-submit) are disabled for this assessment only.
          </span>
        </div>
      )}

      {mode === 'custom' && (
        <div className="space-y-4">
          <div className="grid gap-2.5 sm:grid-cols-2">
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-zinc-200 bg-white p-3 text-xs transition-colors hover:border-teal-500/60 dark:border-zinc-800 dark:bg-zinc-900">
              <input
                type="checkbox"
                checked={current.fullscreenRequired}
                onChange={(e) => patch({ fullscreenRequired: e.target.checked })}
                className="mt-0.5 h-4 w-4 rounded accent-teal-600"
              />
              <div>
                <p className="flex items-center gap-1.5 font-semibold text-zinc-900 dark:text-white">
                  <Maximize2 className="h-3.5 w-3.5 text-teal-600" />
                  Enforce Fullscreen
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  Require fullscreen; exiting logs a violation and prompts immediate re-entry.
                </p>
              </div>
            </label>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-zinc-200 bg-white p-3 text-xs transition-colors hover:border-teal-500/60 dark:border-zinc-800 dark:bg-zinc-900">
              <input
                type="checkbox"
                checked={current.blockCopyPaste}
                onChange={(e) => patch({ blockCopyPaste: e.target.checked })}
                className="mt-0.5 h-4 w-4 rounded accent-teal-600"
              />
              <div>
                <p className="flex items-center gap-1.5 font-semibold text-zinc-900 dark:text-white">
                  <ClipboardX className="h-3.5 w-3.5 text-rose-500" />
                  Block Copy / Paste &amp; Right-Click
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  Disables copy, cut, paste, shortcuts, and logs violations if attempted.
                </p>
              </div>
            </label>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-zinc-200 bg-white p-3 text-xs transition-colors hover:border-teal-500/60 dark:border-zinc-800 dark:bg-zinc-900">
              <input
                type="checkbox"
                checked={current.autoSubmitOnViolation}
                onChange={(e) => patch({ autoSubmitOnViolation: e.target.checked })}
                className="mt-0.5 h-4 w-4 rounded accent-teal-600"
              />
              <div>
                <p className="flex items-center gap-1.5 font-semibold text-zinc-900 dark:text-white">
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
                  Auto-Submit on Limit Exceeded
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  Automatically submit the test when violations reach the configured limit.
                </p>
              </div>
            </label>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-zinc-200 bg-white p-3 text-xs transition-colors hover:border-teal-500/60 dark:border-zinc-800 dark:bg-zinc-900">
              <input
                type="checkbox"
                checked={current.multiFaceDetection}
                onChange={(e) => patch({ multiFaceDetection: e.target.checked })}
                className="mt-0.5 h-4 w-4 rounded accent-teal-600"
              />
              <div>
                <p className="flex items-center gap-1.5 font-semibold text-zinc-900 dark:text-white">
                  <Lock className="h-3.5 w-3.5 text-blue-500" />
                  Multi-Face Check
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  Flag webcam snapshots when multiple faces or no face are detected.
                </p>
              </div>
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField
              label="Number of Violations Limit"
              htmlFor="asg-proc-max-violations"
              hint="Total flags allowed (1–100)"
            >
              <Input
                id="asg-proc-max-violations"
                type="number"
                min={1}
                max={100}
                value={String(current.maxViolations)}
                onChange={(e) =>
                  patch({ maxViolations: Math.max(1, Number(e.target.value) || 1) })
                }
              />
            </FormField>

            <FormField
              label="Tab Switch Limit"
              htmlFor="asg-proc-tab-limit"
              hint="0 = count toward total limit only"
            >
              <Input
                id="asg-proc-tab-limit"
                type="number"
                min={0}
                max={50}
                value={String(current.tabSwitchLimit)}
                onChange={(e) =>
                  patch({ tabSwitchLimit: Math.max(0, Number(e.target.value) || 0) })
                }
              />
            </FormField>

            <FormField
              label="Snapshot Interval (sec)"
              htmlFor="asg-proc-snap"
              hint="Heartbeat check (5–300s)"
            >
              <Input
                id="asg-proc-snap"
                type="number"
                min={5}
                max={300}
                value={String(current.webcamSnapshotIntervalSec)}
                onChange={(e) =>
                  patch({
                    webcamSnapshotIntervalSec: Math.max(5, Number(e.target.value) || 30),
                  })
                }
              />
            </FormField>
          </div>
        </div>
      )}
    </div>
  );
};

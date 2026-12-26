'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import {
  AssessmentRoundScoreDTO,
  AssessmentStudentStatusDTO,
  ROUND_LABELS,
  RoundType,
} from '@mock/types';
import {
  Badge,
  Button,
  FormField,
  Input,
  Modal,
  SegmentedControl,
  useToast,
} from '@mock/ui';
import { adminAssessmentsService } from '@/services/assessments.service';

export interface RollbackAttemptModalProps {
  open: boolean;
  onClose: () => void;
  assignmentId: string;
  assignmentTitle: string;
  isWindowClosed: boolean;
  student: AssessmentStudentStatusDTO | null;
  onRolledBack: () => void;
}

const QUICK_REASONS = [
  'Network disconnect / browser crash',
  'Accidental early submit',
  'Proctoring false positive',
  'Technical / compiler issue',
];

export const RollbackAttemptModal: React.FC<RollbackAttemptModalProps> = ({
  open,
  onClose,
  assignmentId,
  assignmentTitle,
  isWindowClosed,
  student,
  onRolledBack,
}) => {
  const { pushToast } = useToast();
  const [scope, setScope] = useState<'ROUND' | 'FULL'>('ROUND');
  const [mode, setMode] = useState<'CLEAN' | 'REOPEN'>('CLEAN');
  const [selectedRound, setSelectedRound] = useState<RoundType | null>(null);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const startedRounds: AssessmentRoundScoreDTO[] = useMemo(
    () => student?.roundScores.filter((r) => Boolean(r.attemptId) && r.status !== 'NOT_STARTED') ?? [],
    [student]
  );

  const isMultiRound = Boolean(student?.mockSessionId) || startedRounds.length > 1;

  useEffect(() => {
    if (!open || !student) return;
    setScope(startedRounds.length > 0 ? 'ROUND' : 'FULL');
    setMode('CLEAN');
    const lastRound = startedRounds[startedRounds.length - 1]?.roundType ?? student.currentRound ?? null;
    setSelectedRound(lastRound);
    setReason('');
  }, [open, student, startedRounds]);

  if (!student) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3) {
      pushToast('Please enter a rollback reason (minimum 3 characters)', 'error');
      return;
    }
    if (scope === 'ROUND' && !selectedRound) {
      pushToast('Select a round to roll back', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const effectiveMode = scope === 'FULL' && isMultiRound ? 'CLEAN' : mode;
      const res = await adminAssessmentsService.rollbackAttempt(assignmentId, {
        studentId: student.studentId,
        scope,
        mode: effectiveMode,
        roundType: scope === 'ROUND' ? selectedRound ?? undefined : undefined,
        reason: reason.trim(),
      });
      pushToast(
        res.statusAfter === 'NOT_STARTED'
          ? `Reset ${student.name}'s attempt — ready for fresh retake`
          : `Rolled back ${selectedRound ? `Round R${selectedRound}` : 'attempt'} to In-Progress`,
        'success'
      );
      onRolledBack();
      onClose();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Rollback failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Rollback Attempt — ${student.name}`}
      description={`${assignmentTitle} · ${student.email}${student.rollNumber ? ` · ${student.rollNumber}` : ''}`}
      className="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="info">{student.status}</Badge>
            <span className="font-mono text-zinc-600 dark:text-zinc-300">
              Attempts used: {student.attemptsUsed}
            </span>
            <Badge tone={student.violationsCount > 0 ? 'danger' : 'neutral'}>
              {student.violationsCount} flag(s)
            </Badge>
          </div>
          {student.scorePct !== undefined && (
            <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100">
              Current Score: {student.totalScore ?? 0}/{student.totalMaxScore ?? 0} ({student.scorePct}%)
            </span>
          )}
        </div>

        {isWindowClosed && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-300/80 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <p>
              This assessment window is currently closed. Remember to click{' '}
              <strong>Extend +24h</strong> on the header banner so {student.name} can enter the
              rolled-back test.
            </p>
          </div>
        )}

        {/* Scope Selection */}
        {startedRounds.length > 0 && (
          <div className="space-y-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Rollback Scope
            </label>
            <SegmentedControl
              value={scope}
              onChange={(val) => {
                setScope(val);
                if (val === 'FULL' && isMultiRound) {
                  setMode('CLEAN');
                }
              }}
              options={[
                { value: 'ROUND', label: 'Specific Round' },
                {
                  value: 'FULL',
                  label: isMultiRound ? 'Full Assessment Reset (All Rounds)' : 'Full Reset',
                },
              ]}
            />
          </div>
        )}

        {/* Round Selector (when ROUND scope) */}
        {scope === 'ROUND' && startedRounds.length > 0 && (
          <div className="space-y-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Select Round to Roll Back
            </label>
            <div className="grid gap-2 sm:grid-cols-2">
              {startedRounds.map((rs) => {
                const active = selectedRound === rs.roundType;
                return (
                  <button
                    key={rs.roundType}
                    type="button"
                    onClick={() => setSelectedRound(rs.roundType)}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-all ${
                      active
                        ? 'border-rose-500 bg-rose-50/70 text-rose-900 ring-1 ring-rose-500/30 dark:border-rose-500 dark:bg-rose-950/30 dark:text-rose-100'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
                    }`}
                  >
                    <span className="font-bold">
                      R{rs.roundType} · {ROUND_LABELS[rs.roundType]}
                    </span>
                    <span className="font-mono text-[11px]">
                      {rs.finalScore ?? 0}/{rs.maxPossibleScore ?? 0}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Rollback Mode (Clean Retake vs Re-open In-Progress) */}
        {!(scope === 'FULL' && isMultiRound) && (
          <div className="space-y-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Rollback Action
            </label>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setMode('CLEAN')}
                className={`rounded-xl border p-3 text-left transition-all ${
                  mode === 'CLEAN'
                    ? 'border-rose-500 bg-rose-50/70 dark:border-rose-500 dark:bg-rose-950/30'
                    : 'border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900'
                }`}
              >
                <p className="text-xs font-bold text-zinc-950 dark:text-white">Clean Retake</p>
                <p className="mt-1 text-[11px] text-zinc-500">
                  Wipes answers, code submissions, R1 evaluations, and proctoring flags so the student
                  restarts from scratch.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setMode('REOPEN')}
                className={`rounded-xl border p-3 text-left transition-all ${
                  mode === 'REOPEN'
                    ? 'border-teal-500 bg-teal-50/70 dark:border-teal-500 dark:bg-teal-950/30'
                    : 'border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900'
                }`}
              >
                <p className="text-xs font-bold text-zinc-950 dark:text-white">
                  Re-open In-Progress
                </p>
                <p className="mt-1 text-[11px] text-zinc-500">
                  Preserves saved answers and code, clears proctoring violation flags, and issues a
                  fresh round timer.
                </p>
              </button>
            </div>
          </div>
        )}

        {scope === 'FULL' && isMultiRound && (
          <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3 text-xs text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
            <strong>Full Assessment Reset:</strong> Deletes the student&apos;s entire Mock Session
            and all round attempts ({startedRounds.length} rounds) for this attempt, resetting
            their tries so they can retake the whole assessment cleanly.
          </div>
        )}

        {/* Mandatory Reason for Audit Log */}
        <FormField label="Rollback Reason (Recorded in Audit Log)" htmlFor="rb-reason" required>
          <Input
            id="rb-reason"
            placeholder="e.g., Auto-submitted due to network drop during Round 3"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {QUICK_REASONS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setReason(preset)}
                className="rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-medium text-zinc-600 transition-colors hover:border-zinc-300 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
              >
                {preset}
              </button>
            ))}
          </div>
        </FormField>

        <div className="flex justify-end gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="danger" loading={submitting}>
            <RotateCcw className="h-3.5 w-3.5" />
            Confirm Rollback
          </Button>
        </div>
      </form>
    </Modal>
  );
};

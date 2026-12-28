'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Headphones,
  PenLine,
  ShieldAlert,
  SlidersHorizontal,
  XCircle,
} from 'lucide-react';
import {
  AssessmentRoundScoreDTO,
  AssessmentStudentStatusDTO,
  AttemptResultDTO,
  AttemptStatus,
  EvaluationStatus,
  EvaluationTaskDTO,
  ProctoringEventDTO,
  ROUND_LABELS,
  RoundType,
} from '@mock/types';
import {
  Badge,
  Button,
  Card,
  CardSkeleton,
  FormField,
  Input,
  Modal,
  useToast,
} from '@mock/ui';
import { adminAssessmentsService } from '@/services/assessments.service';

export interface CandidateInspectModalProps {
  open: boolean;
  onClose: () => void;
  student: AssessmentStudentStatusDTO | null;
  initialRoundType?: RoundType;
  r1Only?: boolean;
  onUpdated: () => void;
}

export const TaskRubricGrader: React.FC<{
  task: EvaluationTaskDTO;
  onGraded: () => void;
  showStudent?: boolean;
  hasNextPending?: boolean;
}> = ({ task, onGraded, showStudent = false, hasNextPending = false }) => {
  const { pushToast } = useToast();
  const [scores, setScores] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    task.rubric?.criteria.forEach((c) => {
      init[c.key] = Math.floor(c.maxMarks / 2);
    });
    return init;
  });
  const [comment, setComment] = useState('');
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let url: string | null = null;
    if (task.audioAssetId) {
      adminAssessmentsService
        .fetchMediaBlobUrl(task.audioAssetId)
        .then((u) => {
          url = u;
          setAudioUrl(u);
        })
        .catch(() => setAudioUrl(null));
    } else {
      setAudioUrl(null);
    }
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [task.audioAssetId]);

  const isCompleted = task.status === EvaluationStatus.COMPLETED;
  const rubricEarned = task.rubric
    ? task.rubric.criteria.reduce((sum, c) => sum + (scores[c.key] ?? 0), 0)
    : 0;
  const rubricMax = task.rubric
    ? task.rubric.criteria.reduce((sum, c) => sum + c.maxMarks, 0)
    : 0;
  const scaledPreview =
    rubricMax > 0 ? Math.round((rubricEarned / rubricMax) * task.maxScore * 100) / 100 : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await adminAssessmentsService.submitEvaluationReview(task.id, {
        scoresByCriterion: scores,
        comment: comment.trim() || undefined,
      });
      pushToast('Evaluation submitted and score updated', 'success');
      onGraded();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Evaluation failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex h-full flex-col justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-zinc-100 pb-2.5 dark:border-zinc-800">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="info">
                {task.subType === 'SPEAKING' ? (
                  <Headphones className="mr-1 h-3 w-3" />
                ) : (
                  <PenLine className="mr-1 h-3 w-3" />
                )}
                {task.subType}
              </Badge>
              <h4 className="text-sm font-bold text-zinc-950 dark:text-white">
                {task.promptTitle}
              </h4>
              {showStudent && task.studentName && (
                <Badge tone="neutral">{task.studentName}</Badge>
              )}
            </div>
            <p className="text-xs leading-relaxed text-zinc-500">{task.promptText}</p>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={isCompleted ? 'success' : 'warning'}>{task.status}</Badge>
            {task.finalAveragedScore !== undefined && (
              <Badge tone="info" className="font-mono font-bold">
                {task.finalAveragedScore} / {task.maxScore}
              </Badge>
            )}
          </div>
        </div>

        {task.subType === 'SPEAKING' ? (
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              Recorded Speaking Response
            </p>
            {audioUrl ? (
              <audio controls src={audioUrl} className="w-full" />
            ) : (
              <p className="text-xs text-zinc-500">No audio recording uploaded for this prompt.</p>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="mb-1.5 flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Written Submission
              </p>
              <Badge tone="neutral">{task.wordCount ?? 0} words</Badge>
            </div>
            <p className="max-h-32 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-zinc-800 dark:text-zinc-200">
              {task.writingText || '(empty submission)'}
            </p>
          </div>
        )}

        {task.reviews.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              Submitted Reviews
            </p>
            {task.reviews.map((rev, i) => (
              <div
                key={i}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200/80 bg-zinc-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-950"
              >
                <span className="font-medium">
                  {rev.evaluatorName ?? 'Reviewer'} {rev.comment ? `— "${rev.comment}"` : ''}
                </span>
                <Badge tone="info" className="font-mono">
                  {rev.totalScore} / {task.maxScore}
                </Badge>
              </div>
            ))}
          </div>
        )}

        {!isCompleted && task.rubric && (
          <form
            onSubmit={handleSubmit}
            className="space-y-3 border-t border-zinc-100 pt-3 dark:border-zinc-800"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-teal-700 dark:text-teal-300">
                Rubric: {task.rubric.name}
              </p>
              <div className="rounded-lg bg-teal-50 px-2.5 py-1 font-mono text-xs font-bold text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
                Score Preview: {scaledPreview} / {task.maxScore} ({rubricEarned}/{rubricMax} raw)
              </div>
            </div>

            <div className="space-y-1.5">
              {task.rubric.criteria.map((c) => {
                const current = scores[c.key] ?? 0;
                const useQuickPills = Number.isInteger(c.maxMarks) && c.maxMarks <= 10;
                return (
                  <div
                    key={c.key}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200/90 px-3 py-1.5 text-xs dark:border-zinc-800"
                  >
                    <div>
                      <p className="font-semibold text-zinc-900 dark:text-zinc-100">{c.label}</p>
                      <p className="text-[10px] text-zinc-500">Max {c.maxMarks} pts</p>
                    </div>

                    {useQuickPills ? (
                      <div className="flex flex-wrap items-center gap-1">
                        {Array.from({ length: c.maxMarks + 1 }, (_, n) => n).map((val) => {
                          const active = current === val;
                          return (
                            <button
                              key={val}
                              type="button"
                              onClick={() => setScores((prev) => ({ ...prev, [c.key]: val }))}
                              className={`h-7 min-w-[28px] rounded-lg px-2 font-mono text-xs font-bold transition-all ${
                                active
                                  ? 'bg-teal-600 text-white shadow-sm'
                                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                              }`}
                            >
                              {val}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <Input
                        type="number"
                        min={0}
                        max={c.maxMarks}
                        step="0.5"
                        value={String(current)}
                        onChange={(e) =>
                          setScores((prev) => ({
                            ...prev,
                            [c.key]: Math.min(c.maxMarks, Math.max(0, Number(e.target.value) || 0)),
                          }))
                        }
                        className="w-20 text-center font-mono"
                      />
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Input
                placeholder="Evaluation feedback comment (optional)..."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                className="flex-1"
              />
              <Button type="submit" variant="secondary" loading={submitting}>
                <ClipboardCheck className="h-4 w-4" />
                {hasNextPending ? 'Submit & Next Pending' : 'Submit Evaluation'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export const CandidateInspectModal: React.FC<CandidateInspectModalProps> = ({
  open,
  onClose,
  student,
  initialRoundType,
  r1Only = false,
  onUpdated,
}) => {
  const { pushToast } = useToast();
  const [selectedRound, setSelectedRound] = useState<RoundType | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [subPane, setSubPane] = useState<'tasks' | 'reviews' | 'proctoring'>('tasks');
  const [showOverride, setShowOverride] = useState(false);

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AttemptResultDTO | null>(null);
  const [events, setEvents] = useState<ProctoringEventDTO[]>([]);
  const [overrideScoreInput, setOverrideScoreInput] = useState('');
  const [overrideReasonInput, setOverrideReasonInput] = useState('');
  const [savingOverride, setSavingOverride] = useState(false);

  const allAttemptedRounds: AssessmentRoundScoreDTO[] =
    student?.roundScores.filter((r) => r.attemptId && r.status !== 'NOT_STARTED') ?? [];
  const attemptedRounds: AssessmentRoundScoreDTO[] = r1Only
    ? allAttemptedRounds.filter((r) => r.roundType === RoundType.COMMUNICATION)
    : allAttemptedRounds;

  useEffect(() => {
    if (!open || !student) return;
    setShowOverride(false);
    if (r1Only) {
      const r1 = attemptedRounds.find((r) => r.roundType === RoundType.COMMUNICATION);
      setSelectedRound(r1 ? r1.roundType : null);
      if (!r1) {
        setResult(null);
        setEvents([]);
      }
      return;
    }
    const preferredPending = attemptedRounds.find((r) => r.pendingEvalCount > 0);
    if (
      initialRoundType &&
      attemptedRounds.some((r) => r.roundType === initialRoundType)
    ) {
      setSelectedRound(initialRoundType);
    } else if (preferredPending) {
      setSelectedRound(preferredPending.roundType);
    } else if (attemptedRounds[0]) {
      setSelectedRound(attemptedRounds[0].roundType);
    } else {
      setSelectedRound(null);
      setResult(null);
      setEvents([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, student?.studentId, initialRoundType, r1Only]);

  const activeRoundSummary = attemptedRounds.find((r) => r.roundType === selectedRound);

  const loadRoundDetails = useCallback(async () => {
    if (!activeRoundSummary?.attemptId) {
      setResult(null);
      setEvents([]);
      return;
    }
    setLoading(true);
    try {
      const [evRes, resData] = await Promise.all([
        adminAssessmentsService.getProctoringEvents(activeRoundSummary.attemptId).catch(() => []),
        activeRoundSummary.status !== AttemptStatus.IN_PROGRESS
          ? adminAssessmentsService.getAttemptResult(activeRoundSummary.attemptId).catch(() => null)
          : Promise.resolve(null),
      ]);
      setEvents(evRes.filter((ev) => ev.type !== 'SNAPSHOT'));
      setResult(resData);
      if (resData?.evaluationTasks && resData.evaluationTasks.length > 0) {
        setSubPane('tasks');
        const nextPending = resData.evaluationTasks.find(
          (t) => t.status !== EvaluationStatus.COMPLETED
        );
        setSelectedTaskId((prev) => {
          if (
            prev &&
            resData.evaluationTasks!.some(
              (t) => t.id === prev && (t.status !== EvaluationStatus.COMPLETED || !nextPending)
            )
          ) {
            return prev;
          }
          return nextPending?.id ?? resData.evaluationTasks![0].id;
        });
      } else {
        setSelectedTaskId(null);
        setSubPane('reviews');
      }
      if (resData?.attempt) {
        setOverrideScoreInput(String(resData.attempt.finalScore));
        setOverrideReasonInput(resData.attempt.overrideReason ?? '');
      } else {
        setOverrideScoreInput(String(activeRoundSummary.finalScore ?? 0));
        setOverrideReasonInput(activeRoundSummary.overrideReason ?? '');
      }
    } finally {
      setLoading(false);
    }
  }, [
    activeRoundSummary?.attemptId,
    activeRoundSummary?.status,
    activeRoundSummary?.finalScore,
    activeRoundSummary?.overrideReason,
  ]);

  useEffect(() => {
    if (open) {
      loadRoundDetails();
    }
  }, [open, loadRoundDetails]);

  const handleSaveOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoundSummary?.attemptId) return;
    if (!overrideReasonInput.trim() || overrideReasonInput.trim().length < 3) {
      pushToast('Please provide a brief reason (min 3 characters)', 'error');
      return;
    }
    setSavingOverride(true);
    try {
      await adminAssessmentsService.overrideAttemptScore(activeRoundSummary.attemptId, {
        overriddenScore: Number(overrideScoreInput) || 0,
        reason: overrideReasonInput.trim(),
      });
      pushToast('Score saved and recorded in audit log', 'success');
      setShowOverride(false);
      await loadRoundDetails();
      onUpdated();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to update score', 'error');
    } finally {
      setSavingOverride(false);
    }
  };

  if (!student) return null;

  const evalTasks = result?.evaluationTasks ?? [];
  const hasEvalTasks = evalTasks.length > 0;
  const activeTask =
    evalTasks.find((t) => t.id === selectedTaskId) ??
    evalTasks.find((t) => t.status !== EvaluationStatus.COMPLETED) ??
    evalTasks[0] ??
    null;
  const pendingCountInRound = evalTasks.filter((t) => t.status !== EvaluationStatus.COMPLETED).length;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={r1Only ? `Evaluate Round 1 — ${student.name}` : `Evaluate & Inspect — ${student.name}`}
      description={`${student.email}${student.rollNumber ? ` · Roll: ${student.rollNumber}` : ''}${student.year ? ` · Year ${student.year}` : ''}`}
      className="max-w-6xl"
    >
      <div className="max-h-[82vh] space-y-4 overflow-y-auto pr-1">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50/80 px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="flex flex-wrap items-center gap-2">
            {attemptedRounds.length === 0 ? (
              <span className="text-xs text-zinc-500">
                {r1Only ? 'No Round 1 attempt submitted yet' : 'No rounds attempted yet'}
              </span>
            ) : r1Only && activeRoundSummary ? (
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="info" className="font-semibold">
                  R1 · {ROUND_LABELS[RoundType.COMMUNICATION]}
                </Badge>
                <span className="font-mono text-xs font-bold text-zinc-800 dark:text-zinc-200">
                  Score: {activeRoundSummary.finalScore ?? 0}/{activeRoundSummary.maxPossibleScore ?? 0}
                </span>
                {activeRoundSummary.pendingEvalCount > 0 && (
                  <Badge tone="warning">{activeRoundSummary.pendingEvalCount} pending</Badge>
                )}
              </div>
            ) : (
              attemptedRounds.map((rs) => {
                const active = rs.roundType === selectedRound;
                return (
                  <button
                    key={rs.roundType}
                    type="button"
                    onClick={() => setSelectedRound(rs.roundType)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all ${
                      active
                        ? 'border-teal-600 bg-teal-600 text-white shadow-sm'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300'
                    }`}
                  >
                    <span>
                      R{rs.roundType} · {ROUND_LABELS[rs.roundType]}
                    </span>
                    <span
                      className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                        active
                          ? 'bg-teal-700 text-white'
                          : rs.pendingEvalCount > 0
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                      }`}
                    >
                      {rs.finalScore ?? 0}/{rs.maxPossibleScore ?? 0}
                      {rs.pendingEvalCount > 0 ? ` · ${rs.pendingEvalCount} pending` : ''}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!r1Only && (
              <div className="text-right">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Total:{' '}
                </span>
                <span className="font-mono text-sm font-extrabold text-teal-600 dark:text-teal-400">
                  {student.totalMaxScore
                    ? `${student.totalScore ?? 0}/${student.totalMaxScore} (${student.scorePct ?? 0}%)`
                    : 'Pending'}
                </span>
              </div>
            )}

            {activeRoundSummary && activeRoundSummary.status !== AttemptStatus.IN_PROGRESS && (
              <Button
                size="sm"
                variant={showOverride ? 'secondary' : 'outline'}
                onClick={() => setShowOverride((v) => !v)}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                {showOverride ? 'Hide Score Adjust' : r1Only ? 'Adjust R1 Score' : 'Adjust Score'}
              </Button>
            )}
          </div>
        </div>

        {showOverride && activeRoundSummary && activeRoundSummary.status !== AttemptStatus.IN_PROGRESS && (
          <form
            onSubmit={handleSaveOverride}
            className="grid items-end gap-3 rounded-xl border border-teal-200 bg-teal-50/50 p-3.5 dark:border-teal-900/50 dark:bg-teal-950/20 sm:grid-cols-12"
          >
            <div className="sm:col-span-3">
              <FormField
                label={`Round R${activeRoundSummary.roundType} Score (Max ${activeRoundSummary.maxPossibleScore ?? 0})`}
                htmlFor="adm-override-score"
              >
                <Input
                  id="adm-override-score"
                  type="number"
                  step="0.5"
                  min={0}
                  value={overrideScoreInput}
                  onChange={(e) => setOverrideScoreInput(e.target.value)}
                  className="font-mono font-bold"
                  required
                />
              </FormField>
            </div>
            <div className="sm:col-span-6">
              <FormField label="Admin Evaluation / Override Note" htmlFor="adm-override-reason">
                <Input
                  id="adm-override-reason"
                  placeholder="e.g., Awarded partial credit for edge case logic"
                  value={overrideReasonInput}
                  onChange={(e) => setOverrideReasonInput(e.target.value)}
                  required
                />
              </FormField>
            </div>
            <div className="sm:col-span-3">
              <Button type="submit" variant="secondary" loading={savingOverride} className="w-full">
                Save Override
              </Button>
            </div>
            {result?.attempt.originalScore !== undefined &&
              result?.attempt.overriddenScore !== undefined && (
                <p className="text-[11px] text-amber-700 dark:text-amber-300 sm:col-span-12">
                  Original Auto Score: {result.attempt.originalScore} → Overridden:{' '}
                  {result.attempt.overriddenScore}
                  {result.attempt.overrideReason ? ` (${result.attempt.overrideReason})` : ''}
                </p>
              )}
          </form>
        )}

        {loading ? (
          <CardSkeleton lines={6} />
        ) : attemptedRounds.length === 0 ? (
          <Card className="py-10 text-center text-sm text-zinc-500">
            This candidate has not started any rounds in this assessment yet.
          </Card>
        ) : hasEvalTasks ? (
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800">
                  <button
                    type="button"
                    onClick={() => setSubPane('tasks')}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                      subPane === 'tasks'
                        ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-900 dark:text-white'
                        : 'text-zinc-500 hover:text-zinc-800'
                    }`}
                  >
                    R1 Tasks ({evalTasks.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubPane('reviews')}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                      subPane === 'reviews'
                        ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-900 dark:text-white'
                        : 'text-zinc-500 hover:text-zinc-800'
                    }`}
                  >
                    L/R Answers ({result?.reviews.length ?? 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubPane('proctoring')}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                      subPane === 'proctoring'
                        ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-900 dark:text-white'
                        : 'text-zinc-500 hover:text-zinc-800'
                    }`}
                  >
                    Flags ({events.length})
                  </button>
                </div>

                {pendingCountInRound > 0 && (
                  <Badge tone="warning">{pendingCountInRound} left</Badge>
                )}
              </div>

              {subPane === 'tasks' && (
                <div className="max-h-[54vh] space-y-2 overflow-y-auto pr-1">
                  {evalTasks.map((task, idx) => {
                    const isSelected = activeTask?.id === task.id;
                    const done = task.status === EvaluationStatus.COMPLETED;
                    return (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => setSelectedTaskId(task.id)}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-all ${
                          isSelected
                            ? 'border-teal-500 bg-teal-50/70 ring-1 ring-teal-500/30 dark:border-teal-500 dark:bg-teal-950/40'
                            : 'border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900'
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-1.5">
                            {task.subType === 'SPEAKING' ? (
                              <Headphones className="h-3.5 w-3.5 shrink-0 text-blue-500" />
                            ) : (
                              <PenLine className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                            )}
                            <span className="truncate text-xs font-bold text-zinc-900 dark:text-white">
                              #{idx + 1} · {task.promptTitle}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-500">
                            {task.subType === 'SPEAKING'
                              ? task.audioAssetId
                                ? 'Audio recorded'
                                : 'No audio'
                              : `${task.wordCount ?? 0} words`}
                          </p>
                        </div>

                        <Badge tone={done ? 'success' : 'warning'}>
                          {done ? `${task.finalAveragedScore}/${task.maxScore}` : 'PENDING'}
                        </Badge>
                      </button>
                    );
                  })}
                </div>
              )}

              {subPane === 'reviews' && (
                <div className="max-h-[54vh] space-y-2 overflow-y-auto pr-1">
                  {(result?.reviews ?? []).map((rev, idx) => (
                    <div
                      key={rev.questionId}
                      className="space-y-1 rounded-xl border border-zinc-200 bg-white p-3 text-xs dark:border-zinc-800 dark:bg-zinc-900"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">
                          Q{idx + 1}. {rev.title}
                        </span>
                        <Badge tone={rev.isCorrect ? 'success' : 'neutral'} className="font-mono">
                          {rev.marksAwarded} marks
                        </Badge>
                      </div>
                      {rev.subQuestionReviews && rev.subQuestionReviews.length > 0 && (
                        <div className="space-y-1">
                          {rev.subQuestionReviews.map((sq, sqIdx) => (
                            <p key={sq.id} className="text-[11px] text-zinc-600 dark:text-zinc-400">
                              <span className="font-semibold">
                                #{sqIdx + 1} ({sq.marksAwarded}/{sq.maxMarks}):
                              </span>{' '}
                              {sq.studentAnswer ?? '—'} · Key: {sq.correctAnswer ?? '—'}
                            </p>
                          ))}
                        </div>
                      )}
                      {rev.options && rev.options.length > 0 && (
                        <p className="text-[11px] text-zinc-500">
                          Picked:{' '}
                          {rev.selectedOptionIndex !== undefined
                            ? rev.options[rev.selectedOptionIndex]
                            : '—'}{' '}
                          · Key:{' '}
                          {rev.correctOptionIndex !== undefined
                            ? rev.options[rev.correctOptionIndex]
                            : '—'}
                        </p>
                      )}
                      {rev.submittedText !== undefined && (
                        <p className="line-clamp-3 whitespace-pre-wrap rounded bg-zinc-50 p-2 text-[11px] text-zinc-600 dark:bg-zinc-950 dark:text-zinc-300">
                          {rev.submittedText || '(empty writing response)'}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {subPane === 'proctoring' && (
                <div className="max-h-[54vh] space-y-1.5 overflow-y-auto pr-1">
                  {events.length === 0 ? (
                    <Card className="py-6 text-center text-xs text-zinc-500">
                      No proctoring flags recorded for this round.
                    </Card>
                  ) : (
                    events.map((ev) => (
                      <div
                        key={ev.id}
                        className="flex items-center justify-between rounded-lg bg-rose-50/70 px-3 py-2 text-xs dark:bg-rose-950/30"
                      >
                        <span className="font-mono font-semibold text-rose-800 dark:text-rose-200">
                          {ev.type} ({ev.severity})
                        </span>
                        <span className="text-[11px] text-zinc-500">
                          {new Date(ev.createdAt).toLocaleString()}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            <div className="lg:col-span-7">
              {activeTask && (
                <TaskRubricGrader
                  key={activeTask.id}
                  task={activeTask}
                  hasNextPending={pendingCountInRound > (activeTask.status !== EvaluationStatus.COMPLETED ? 1 : 0)}
                  onGraded={() => {
                    loadRoundDetails();
                    onUpdated();
                  }}
                />
              )}
            </div>
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-8">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                Submission Review ({result?.reviews.length ?? 0} items)
              </h3>
              {result?.reviews && result.reviews.length > 0 ? (
                <div className="max-h-[54vh] space-y-2.5 overflow-y-auto pr-1">
                  {result.reviews.map((rev, idx) => (
                    <div
                      key={rev.questionId}
                      className="space-y-2 rounded-xl border border-zinc-200 bg-white p-3.5 text-xs dark:border-zinc-800 dark:bg-zinc-900"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-semibold text-zinc-900 dark:text-white">
                          {rev.isCorrect ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                          ) : (
                            <XCircle className="h-4 w-4 text-rose-500" />
                          )}
                          Q{idx + 1}. {rev.title}
                        </span>
                        <Badge tone={rev.isCorrect ? 'success' : 'neutral'} className="font-mono">
                          {rev.marksAwarded} marks
                        </Badge>
                      </div>
                      {rev.options && rev.options.length > 0 && (
                        <p className="text-zinc-600 dark:text-zinc-400">
                          Selected:{' '}
                          <strong>
                            {rev.selectedOptionIndex !== undefined
                              ? rev.options[rev.selectedOptionIndex]
                              : 'Unanswered'}
                          </strong>{' '}
                          · Correct:{' '}
                          <strong className="text-emerald-600 dark:text-emerald-400">
                            {rev.correctOptionIndex !== undefined
                              ? rev.options[rev.correctOptionIndex]
                              : '—'}
                          </strong>
                        </p>
                      )}
                      {rev.submittedCode && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-zinc-500">
                            <span className="flex items-center gap-1 font-semibold">
                              <Code2 className="h-3.5 w-3.5" />
                              {rev.language?.toUpperCase() ?? 'CODE'}
                            </span>
                            <span>
                              Cases passed: {rev.passedCases ?? 0}/{rev.totalCases ?? 0}
                            </span>
                          </div>
                          <pre className="max-h-40 overflow-auto rounded-lg bg-zinc-950 p-2.5 font-mono text-[11px] text-zinc-100">
                            {rev.submittedCode}
                          </pre>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <Card className="py-8 text-center text-xs text-zinc-500">
                  Attempt is in progress or no detailed submission breakdown available yet.
                </Card>
              )}
            </div>

            <div className="space-y-3 lg:col-span-4">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                <ShieldAlert className="h-4 w-4" />
                Proctoring Flags ({events.length})
              </h3>
              {events.length === 0 ? (
                <Card className="py-6 text-center text-xs text-zinc-500">
                  Clean session — zero violations.
                </Card>
              ) : (
                <div className="max-h-[54vh] space-y-1.5 overflow-y-auto pr-1">
                  {events.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between rounded-lg bg-rose-50/70 px-3 py-2 text-xs dark:bg-rose-950/30"
                    >
                      <span className="font-mono font-semibold text-rose-800 dark:text-rose-200">
                        {ev.type}
                      </span>
                      <span className="text-[10px] text-zinc-500">
                        {new Date(ev.createdAt).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};

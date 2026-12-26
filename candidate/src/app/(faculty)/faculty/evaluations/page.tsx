'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Headphones,
  PenLine,
  RefreshCw,
  Users,
} from 'lucide-react';
import { EvaluationStatus, EvaluationTaskDTO } from '@mock/types';
import {
  Badge,
  Button,
  Card,
  DataTable,
  Input,
  MetricTile,
  Modal,
  SegmentedControl,
  Select,
  useToast,
} from '@mock/ui';
import { PortalShellLayout } from '@/components/templates/PortalShellLayout';
import { attemptService } from '@/services/attempt.service';
import { evaluationService } from '@/services/evaluation.service';

type QueueViewMode = 'students' | 'tasks';

interface StudentEvalGroup {
  studentId: string;
  studentName: string;
  studentEmail: string;
  tasks: EvaluationTaskDTO[];
  pendingCount: number;
  inReviewCount: number;
  completedCount: number;
  speakingCount: number;
  writingCount: number;
  gradedScore: number;
  gradedMaxScore: number;
  latestAt: string;
}

export default function FacultyEvaluationsPage() {
  const { pushToast } = useToast();
  const [tasks, setTasks] = useState<EvaluationTaskDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<QueueViewMode>('students');

  // Modal state: grouped by student when opened from By Student view, or single task
  const [activeStudentId, setActiveStudentId] = useState<string | null>(null);
  const [activeTask, setActiveTask] = useState<EvaluationTaskDTO | null>(null);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [comment, setComment] = useState('');
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadQueue = useCallback(async (): Promise<EvaluationTaskDTO[]> => {
    setLoading(true);
    try {
      const data = await evaluationService.listFacultyQueue({
        status: statusFilter as EvaluationStatus | '',
      });
      setTasks(data);
      return data;
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load evaluation queue', 'error');
      return [];
    } finally {
      setLoading(false);
    }
  }, [statusFilter, pushToast]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    let urlToRevoke: string | null = null;
    if (activeTask?.audioAssetId) {
      attemptService
        .fetchAuthenticatedMediaUrl(activeTask.audioAssetId)
        .then((u) => {
          urlToRevoke = u;
          setAudioUrl(u);
        })
        .catch(() => setAudioUrl(null));
    } else {
      setAudioUrl(null);
    }
    return () => {
      if (urlToRevoke) URL.revokeObjectURL(urlToRevoke);
    };
  }, [activeTask]);

  const initTaskForm = (task: EvaluationTaskDTO) => {
    setActiveTask(task);
    const initial: Record<string, number> = {};
    task.rubric?.criteria.forEach((c) => {
      initial[c.key] = Math.floor(c.maxMarks / 2);
    });
    setScores(initial);
    setComment('');
  };

  const openTaskModal = (task: EvaluationTaskDTO, groupStudentId?: string) => {
    setActiveStudentId(groupStudentId ?? task.studentId);
    initTaskForm(task);
  };

  const openStudentModal = (group: StudentEvalGroup) => {
    const firstPending =
      group.tasks.find((t) => t.status !== EvaluationStatus.COMPLETED) ?? group.tasks[0];
    if (!firstPending) return;
    setActiveStudentId(group.studentId);
    initTaskForm(firstPending);
  };

  const closeModal = () => {
    setActiveTask(null);
    setActiveStudentId(null);
  };

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return tasks;
    return tasks.filter(
      (t) =>
        (t.studentName ?? '').toLowerCase().includes(q) ||
        (t.studentEmail ?? '').toLowerCase().includes(q) ||
        t.promptTitle.toLowerCase().includes(q)
    );
  }, [tasks, search]);

  const studentGroups = useMemo<StudentEvalGroup[]>(() => {
    const map = new Map<string, StudentEvalGroup>();
    for (const t of filteredTasks) {
      const existing = map.get(t.studentId);
      const isCompleted = t.status === EvaluationStatus.COMPLETED;
      const isInReview = t.status === EvaluationStatus.IN_REVIEW;
      if (!existing) {
        map.set(t.studentId, {
          studentId: t.studentId,
          studentName: t.studentName ?? 'Student',
          studentEmail: t.studentEmail ?? '',
          tasks: [t],
          pendingCount: isCompleted ? 0 : 1,
          inReviewCount: isInReview ? 1 : 0,
          completedCount: isCompleted ? 1 : 0,
          speakingCount: t.subType === 'SPEAKING' ? 1 : 0,
          writingCount: t.subType === 'WRITING' ? 1 : 0,
          gradedScore: isCompleted ? (t.finalAveragedScore ?? 0) : 0,
          gradedMaxScore: isCompleted ? t.maxScore : 0,
          latestAt: t.updatedAt || t.createdAt,
        });
      } else {
        existing.tasks.push(t);
        if (isCompleted) {
          existing.completedCount++;
          existing.gradedScore += t.finalAveragedScore ?? 0;
          existing.gradedMaxScore += t.maxScore;
        } else {
          existing.pendingCount++;
        }
        if (isInReview) existing.inReviewCount++;
        if (t.subType === 'SPEAKING') existing.speakingCount++;
        else existing.writingCount++;
        const ts = t.updatedAt || t.createdAt;
        if (ts > existing.latestAt) existing.latestAt = ts;
      }
    }
    return Array.from(map.values()).sort((a, b) => b.pendingCount - a.pendingCount);
  }, [filteredTasks]);

  const activeStudentTasks = useMemo(() => {
    if (!activeStudentId) return [];
    return tasks.filter((t) => t.studentId === activeStudentId);
  }, [tasks, activeStudentId]);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTask) return;
    setSubmitting(true);
    try {
      await evaluationService.submitReview(activeTask.id, {
        scoresByCriterion: scores,
        comment: comment || undefined,
      });
      pushToast('Evaluation review submitted', 'success');
      const updated = await loadQueue();
      const nextForStudent = updated.find(
        (t) =>
          t.studentId === (activeStudentId ?? activeTask.studentId) &&
          t.id !== activeTask.id &&
          t.status !== EvaluationStatus.COMPLETED
      );
      if (nextForStudent) {
        initTaskForm(nextForStudent);
      } else {
        closeModal();
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to submit review', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const pendingTotal = tasks.filter((t) => t.status !== EvaluationStatus.COMPLETED).length;
  const completedTotal = tasks.filter((t) => t.status === EvaluationStatus.COMPLETED).length;
  const studentsWithPending = studentGroups.filter((g) => g.pendingCount > 0).length;

  const rubricPreviewEarned = activeTask?.rubric
    ? activeTask.rubric.criteria.reduce((sum, c) => sum + (scores[c.key] ?? 0), 0)
    : 0;
  const rubricPreviewMax = activeTask?.rubric
    ? activeTask.rubric.criteria.reduce((sum, c) => sum + c.maxMarks, 0)
    : 0;

  return (
    <PortalShellLayout
      title="Round 1 Faculty Evaluation Queue"
      subtitle="Evaluate student Speaking recordings and Writing responses against your rubric"
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <MetricTile
            label="Students in Queue"
            value={studentGroups.length}
            hint={`${studentsWithPending} awaiting review`}
            icon={<Users className="h-4 w-4" />}
          />
          <MetricTile
            label="Pending R1 Tasks"
            value={pendingTotal}
            tone={pendingTotal > 0 ? 'amber' : 'teal'}
            icon={<Clock className="h-4 w-4" />}
          />
          <MetricTile
            label="Completed Reviews"
            value={completedTotal}
            tone="teal"
            icon={<CheckCircle2 className="h-4 w-4" />}
          />
        </div>

        <Card className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Input
              placeholder="Search student name, email, prompt..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-60"
            />
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-44"
            >
              <option value="">All Statuses</option>
              <option value={EvaluationStatus.PENDING}>Pending</option>
              <option value={EvaluationStatus.IN_REVIEW}>In Review (Double-Eval)</option>
              <option value={EvaluationStatus.COMPLETED}>Completed</option>
            </Select>
            <Button size="sm" variant="outline" onClick={loadQueue}>
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
          </div>

          <SegmentedControl
            value={viewMode}
            onChange={setViewMode}
            options={[
              { value: 'students', label: 'By Student', badge: String(studentGroups.length) },
              { value: 'tasks', label: 'All Tasks', badge: String(filteredTasks.length) },
            ]}
          />
        </Card>

        {viewMode === 'students' ? (
          <DataTable
            data={studentGroups}
            loading={loading}
            rowKey={(g) => g.studentId}
            emptyMessage="No students in your evaluation queue match this filter."
            columns={[
              {
                key: 'student',
                header: 'Student',
                render: (g) => {
                  const initials = g.studentName
                    .split(/\s+/)
                    .map((p) => p[0] ?? '')
                    .join('')
                    .slice(0, 2)
                    .toUpperCase();
                  return (
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-700 ring-1 ring-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:ring-indigo-900">
                        {initials || 'ST'}
                      </div>
                      <div>
                        <p className="font-semibold text-zinc-950 dark:text-white">
                          {g.studentName}
                        </p>
                        <p className="text-xs text-slate-500">{g.studentEmail}</p>
                      </div>
                    </div>
                  );
                },
              },
              {
                key: 'sections',
                header: 'Submissions',
                render: (g) => (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {g.speakingCount > 0 && (
                      <Badge tone="info">
                        <Headphones className="mr-1 h-3 w-3" />
                        {g.speakingCount} Speaking
                      </Badge>
                    )}
                    {g.writingCount > 0 && (
                      <Badge tone="neutral">
                        <PenLine className="mr-1 h-3 w-3" />
                        {g.writingCount} Writing
                      </Badge>
                    )}
                  </div>
                ),
              },
              {
                key: 'status',
                header: 'Evaluation Status',
                render: (g) =>
                  g.pendingCount > 0 ? (
                    <Badge tone="warning">
                      {g.pendingCount} Pending · {g.completedCount} Done
                    </Badge>
                  ) : (
                    <Badge tone="success">All Completed ({g.completedCount})</Badge>
                  ),
              },
              {
                key: 'score',
                header: 'Graded Score',
                render: (g) =>
                  g.completedCount > 0 ? (
                    <span className="font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100">
                      {Math.round(g.gradedScore * 100) / 100} / {g.gradedMaxScore}
                    </span>
                  ) : (
                    <span className="text-xs text-slate-500">Pending</span>
                  ),
              },
              {
                key: 'action',
                header: 'Action',
                render: (g) => (
                  <Button
                    size="sm"
                    variant={g.pendingCount > 0 ? 'primary' : 'outline'}
                    onClick={() => openStudentModal(g)}
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    {g.pendingCount > 0 ? `Evaluate (${g.pendingCount})` : 'View'}
                  </Button>
                ),
              },
            ]}
          />
        ) : (
          <DataTable
            data={filteredTasks}
            loading={loading}
            rowKey={(t) => t.id}
            emptyMessage="No evaluation tasks in your queue."
            columns={[
              {
                key: 'student',
                header: 'Student',
                render: (t) => (
                  <div>
                    <p className="font-medium">{t.studentName ?? 'Student'}</p>
                    <p className="text-xs text-slate-500">{t.studentEmail}</p>
                  </div>
                ),
              },
              {
                key: 'task',
                header: 'Section / Prompt',
                render: (t) => (
                  <div>
                    <Badge tone="info">{t.subType}</Badge>
                    <p className="mt-1 text-xs font-medium">{t.promptTitle}</p>
                  </div>
                ),
              },
              {
                key: 'evalMode',
                header: 'Evaluation Mode',
                render: (t) =>
                  t.doubleEvaluation
                    ? `Double (${t.reviews.length}/2)`
                    : `Single (${t.reviews.length}/1)`,
              },
              {
                key: 'status',
                header: 'Status',
                render: (t) => (
                  <Badge
                    tone={
                      t.status === EvaluationStatus.COMPLETED
                        ? 'success'
                        : t.status === EvaluationStatus.IN_REVIEW
                        ? 'warning'
                        : 'neutral'
                    }
                  >
                    {t.status}
                  </Badge>
                ),
              },
              {
                key: 'score',
                header: 'Score',
                render: (t) =>
                  t.finalAveragedScore !== undefined
                    ? `${t.finalAveragedScore} / ${t.maxScore}`
                    : 'Pending',
              },
              {
                key: 'actions',
                header: 'Action',
                render: (t) => (
                  <Button
                    size="sm"
                    variant={t.status === EvaluationStatus.COMPLETED ? 'outline' : 'primary'}
                    onClick={() => openTaskModal(t)}
                  >
                    {t.status === EvaluationStatus.COMPLETED ? 'View' : 'Evaluate'}
                  </Button>
                ),
              },
            ]}
          />
        )}
      </div>

      <Modal
        open={Boolean(activeTask)}
        onClose={closeModal}
        title={`Evaluate ${activeTask?.studentName ?? 'Student'}`}
        description={
          activeTask
            ? `${activeTask.subType}: ${activeTask.promptTitle}${activeTask.studentEmail ? ` · ${activeTask.studentEmail}` : ''}`
            : undefined
        }
        className="max-w-3xl"
      >
        {activeTask && (
          <form onSubmit={handleSubmitReview} className="max-h-[78vh] space-y-4 overflow-y-auto pr-1">
            {/* Switch between tasks for this student cleanly */}
            {activeStudentTasks.length > 1 && (
              <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Student Submissions ({activeStudentTasks.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {activeStudentTasks.map((t, idx) => {
                    const selected = t.id === activeTask.id;
                    const done = t.status === EvaluationStatus.COMPLETED;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => initTaskForm(t)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-all ${
                          selected
                            ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200'
                            : done
                              ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300'
                              : 'border-amber-200 bg-white text-slate-700 dark:border-amber-900/40 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        {t.subType === 'SPEAKING' ? (
                          <Headphones className="h-3 w-3" />
                        ) : (
                          <PenLine className="h-3 w-3" />
                        )}
                        <span className="max-w-[160px] truncate">
                          #{idx + 1} {t.promptTitle}
                        </span>
                        <span className="font-mono text-[10px]">
                          {done ? `${t.finalAveragedScore}/${t.maxScore}` : 'Pending'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <Card className="bg-slate-50 p-3 dark:bg-slate-950">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  {activeTask.subType} Prompt — {activeTask.promptTitle}
                </p>
                <Badge tone={activeTask.status === EvaluationStatus.COMPLETED ? 'success' : 'warning'}>
                  {activeTask.status}
                </Badge>
              </div>
              <p className="mt-1 text-sm">{activeTask.promptText}</p>
            </Card>

            {activeTask.subType === 'SPEAKING' ? (
              <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <p className="mb-2 text-xs font-semibold">Student Speaking Recording</p>
                {audioUrl ? (
                  <audio controls src={audioUrl} className="w-full" />
                ) : (
                  <p className="text-xs text-slate-500">No recording uploaded.</p>
                )}
              </div>
            ) : (
              <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-semibold">Student Writing Submission</p>
                  <Badge tone="neutral">{activeTask.wordCount ?? 0} words</Badge>
                </div>
                <p className="max-h-48 overflow-y-auto whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">
                  {activeTask.writingText || '(empty submission)'}
                </p>
              </div>
            )}

            {activeTask.reviews.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase text-slate-500">Submitted Reviews</p>
                {activeTask.reviews.map((rev, i) => (
                  <div
                    key={i}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                  >
                    <span>
                      {rev.evaluatorName ?? 'Reviewer'} {rev.comment ? `— "${rev.comment}"` : ''}
                    </span>
                    <Badge tone="info">{rev.totalScore} pts</Badge>
                  </div>
                ))}
              </div>
            )}

            {activeTask.status !== EvaluationStatus.COMPLETED && activeTask.rubric && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold">
                    Rubric Scoring ({activeTask.rubric.name})
                  </p>
                  <Badge tone="info" className="font-mono">
                    Raw Total: {rubricPreviewEarned} / {rubricPreviewMax} (→{' '}
                    {rubricPreviewMax > 0
                      ? Math.round(((rubricPreviewEarned / rubricPreviewMax) * activeTask.maxScore) * 100) / 100
                      : 0}{' '}
                    / {activeTask.maxScore})
                  </Badge>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  {activeTask.rubric.criteria.map((c) => (
                    <div
                      key={c.key}
                      className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-2.5 text-sm dark:border-slate-800"
                    >
                      <label htmlFor={`crit-${c.key}`} className="text-xs font-semibold">
                        {c.label}
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          id={`crit-${c.key}`}
                          type="range"
                          min={0}
                          max={c.maxMarks}
                          step={0.5}
                          value={scores[c.key] ?? 0}
                          onChange={(e) =>
                            setScores((prev) => ({ ...prev, [c.key]: Number(e.target.value) }))
                          }
                          className="w-24 accent-indigo-600"
                        />
                        <span className="w-12 text-right font-mono text-xs font-bold">
                          {scores[c.key] ?? 0}/{c.maxMarks}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium">Faculty Comments</label>
                  <textarea
                    rows={2}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Feedback on strengths and areas to improve..."
                    className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={closeModal}>
                Close
              </Button>
              {activeTask.status !== EvaluationStatus.COMPLETED && (
                <Button type="submit" loading={submitting}>
                  Submit Rubric Score
                </Button>
              )}
            </div>
          </form>
        )}
      </Modal>
    </PortalShellLayout>
  );
}

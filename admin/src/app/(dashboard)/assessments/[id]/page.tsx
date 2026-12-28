'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Eye,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  AssessmentMonitorDTO,
  AssessmentProctoringConfig,
  AssessmentStudentStatusDTO,
  AssignmentMode,
  DifficultyLevel,
  QuestionDTO,
  ROUND_LABELS,
  RoundType,
} from '@mock/types';
import {
  Badge,
  Button,
  Card,
  DashboardSkeleton,
  DataTable,
  FormField,
  Input,
  MetricTile,
  SegmentedControl,
  Select,
  useToast,
} from '@mock/ui';
import { AdminSidebarLayout } from '@/components/templates/AdminSidebarLayout';
import { AssessmentProctoringForm } from '@/components/organisms/assessments/AssessmentProctoringForm';
import { CandidateInspectModal } from '@/components/organisms/assessments/CandidateInspectModal';
import { RollbackAttemptModal } from '@/components/organisms/assessments/RollbackAttemptModal';
import { adminAssessmentsService } from '@/services/assessments.service';
import { questionsService } from '@/services/questions.service';

type WorkspaceTab = 'questions' | 'scores' | 'evaluate' | 'proctoring' | 'monitor' | 'settings';
type StudentFilter = 'ALL' | 'IN_PROGRESS' | 'COMPLETED' | 'NOT_STARTED';
type EvalStudentFilter = 'ALL' | 'PENDING' | 'ATTEMPTED';

const SOLO_ROUNDS: RoundType[] = [
  RoundType.COMMUNICATION,
  RoundType.TECHNICAL,
  RoundType.DEBUGGING,
  RoundType.AI_CODING,
  RoundType.APTITUDE,
];

function toDatetimeLocalValue(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  const offsetMs = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offsetMs).toISOString().slice(0, 16);
}

export default function ManageAssessmentPage() {
  const params = useParams<{ id: string }>();
  const { pushToast } = useToast();

  const [tab, setTab] = useState<WorkspaceTab>('questions');
  const [monitor, setMonitor] = useState<AssessmentMonitorDTO | null>(null);
  const [loading, setLoading] = useState(true);

  // Per-round question assignment state
  const [activeRound, setActiveRound] = useState<RoundType>(RoundType.APTITUDE);
  const [roundQuestionMap, setRoundQuestionMap] = useState<Record<string, string[]>>({});
  const [roundPool, setRoundPool] = useState<QuestionDTO[]>([]);
  const [allAssignedDetails, setAllAssignedDetails] = useState<Map<string, QuestionDTO>>(new Map());
  const [qSearch, setQSearch] = useState('');
  const [qDiff, setQDiff] = useState('');
  const [savingQuestions, setSavingQuestions] = useState(false);

  // Live Monitor & Evaluation state
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [studentSearch, setStudentSearch] = useState('');
  const [studentStatusFilter, setStudentStatusFilter] = useState<StudentFilter>('ALL');
  const [forcingId, setForcingId] = useState<string | null>(null);
  const [evalStudentFilter, setEvalStudentFilter] = useState<EvalStudentFilter>('ALL');
  const [exportingFormat, setExportingFormat] = useState<'excel' | 'csv' | 'pdf' | null>(null);
  const [inspectTarget, setInspectTarget] = useState<{
    student: AssessmentStudentStatusDTO;
    roundType?: RoundType;
    r1Only?: boolean;
  } | null>(null);
  const [rollbackStudent, setRollbackStudent] = useState<AssessmentStudentStatusDTO | null>(null);

  // Settings tab state
  const [editTitle, setEditTitle] = useState('');
  const [editMode, setEditMode] = useState<AssignmentMode>(AssignmentMode.MULTI_ROUND);
  const [editRounds, setEditRounds] = useState<RoundType[]>([]);
  const [editStartWindow, setEditStartWindow] = useState('');
  const [editEndWindow, setEditEndWindow] = useState('');
  const [editAttemptLimit, setEditAttemptLimit] = useState('1');
  const [editDoubleEval, setEditDoubleEval] = useState(false);
  const [editProctoring, setEditProctoring] = useState<AssessmentProctoringConfig | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingProctoring, setSavingProctoring] = useState(false);

  const loadMonitor = useCallback(async () => {
    try {
      const data = await adminAssessmentsService.getMonitor(params.id);
      setMonitor(data);
      const asg = data.assignment;

      const roundsList =
        asg.rounds && asg.rounds.length > 0
          ? asg.rounds
          : asg.roundType
            ? [asg.roundType]
            : [...SOLO_ROUNDS];

      setRoundQuestionMap((prev) =>
        Object.keys(prev).length > 0 ? prev : asg.roundQuestionMap ?? {}
      );
      setActiveRound((prev) => (roundsList.includes(prev) ? prev : roundsList[0]));

      setEditTitle(asg.title);
      setEditMode(asg.mode);
      setEditRounds(roundsList);
      setEditStartWindow(toDatetimeLocalValue(asg.startWindow));
      setEditEndWindow(toDatetimeLocalValue(asg.endWindow));
      setEditAttemptLimit(String(asg.attemptLimit));
      setEditDoubleEval(asg.doubleEvaluation);
      setEditProctoring(asg.proctoring ?? null);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load assessment', 'error');
    } finally {
      setLoading(false);
    }
  }, [params.id, pushToast]);

  useEffect(() => {
    loadMonitor();
  }, [loadMonitor]);

  // Auto-refresh Monitor tab every 10s
  useEffect(() => {
    if (!autoRefresh || tab !== 'monitor') return;
    const timer = setInterval(() => {
      loadMonitor();
    }, 10000);
    return () => clearInterval(timer);
  }, [autoRefresh, tab, loadMonitor]);

  // Load Question Bank items for activeRound
  const loadRoundQuestions = useCallback(async () => {
    try {
      const res = await questionsService.list({
        roundType: activeRound,
        difficulty: qDiff || undefined,
        search: qSearch.trim() || undefined,
        limit: 100,
      });
      setRoundPool(res.data);
      setAllAssignedDetails((prev) => {
        const next = new Map(prev);
        for (const q of res.data) {
          next.set(q.id, q);
        }
        return next;
      });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load questions', 'error');
    }
  }, [activeRound, qDiff, qSearch, pushToast]);

  useEffect(() => {
    loadRoundQuestions();
  }, [loadRoundQuestions]);

  const assessmentRounds = useMemo(() => {
    if (!monitor) return [];
    const asg = monitor.assignment;
    if (asg.rounds && asg.rounds.length > 0) return asg.rounds;
    if (asg.roundType) return [asg.roundType];
    return [...SOLO_ROUNDS];
  }, [monitor]);

  const scoreRounds = useMemo<RoundType[]>(() => {
    if (!monitor) return [];
    const asg = monitor.assignment;
    if (asg.rounds && asg.rounds.length > 0) {
      return [...asg.rounds].sort((a, b) => a - b);
    }
    if (asg.roundType) return [asg.roundType];
    const fromStudents = new Set<RoundType>();
    monitor.students.forEach((s) => s.roundScores.forEach((r) => fromStudents.add(r.roundType)));
    if (fromStudents.size > 0) {
      return Array.from(fromStudents).sort((a, b) => a - b);
    }
    return [...SOLO_ROUNDS].sort((a, b) => a - b);
  }, [monitor]);

  const assignedForActiveRound = roundQuestionMap[String(activeRound)] ?? [];

  const toggleAssignQuestion = (qId: string) => {
    const key = String(activeRound);
    setRoundQuestionMap((prev) => {
      const current = prev[key] ?? [];
      const exists = current.includes(qId);
      return {
        ...prev,
        [key]: exists ? current.filter((id) => id !== qId) : [...current, qId],
      };
    });
  };

  const moveAssignedQuestion = (index: number, delta: -1 | 1) => {
    const key = String(activeRound);
    setRoundQuestionMap((prev) => {
      const current = [...(prev[key] ?? [])];
      const target = index + delta;
      if (target < 0 || target >= current.length) return prev;
      const [item] = current.splice(index, 1);
      current.splice(target, 0, item);
      return { ...prev, [key]: current };
    });
  };

  const handleSaveQuestions = async () => {
    if (!monitor) return;
    setSavingQuestions(true);
    try {
      const updated = await adminAssessmentsService.assignQuestions(
        monitor.assignment.id,
        roundQuestionMap
      );
      setMonitor((prev) => (prev ? { ...prev, assignment: updated } : prev));
      pushToast('Round questions saved for this assessment', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save round questions', 'error');
    } finally {
      setSavingQuestions(false);
    }
  };

  const handleForceSubmit = async (attemptId: string) => {
    if (!monitor) return;
    setForcingId(attemptId);
    try {
      await adminAssessmentsService.forceSubmitAttempt(monitor.assignment.id, attemptId);
      pushToast('Attempt force-submitted and graded', 'success');
      await loadMonitor();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Force submit failed', 'error');
    } finally {
      setForcingId(null);
    }
  };

  const handleQuickWindowAction = async (action: 'EXTEND_24H' | 'CLOSE_NOW') => {
    if (!monitor) return;
    try {
      const nextEnd =
        action === 'CLOSE_NOW'
          ? new Date(Date.now() - 1000).toISOString()
          : new Date(
              Math.max(Date.now(), new Date(monitor.assignment.endWindow).getTime()) +
                24 * 3600 * 1000
            ).toISOString();
      await adminAssessmentsService.update(monitor.assignment.id, { endWindow: nextEnd });
      pushToast(
        action === 'CLOSE_NOW' ? 'Assessment window closed' : 'Extended assessment window by 24h',
        'success'
      );
      await loadMonitor();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to update schedule', 'error');
    }
  };

  const handleSaveProctoring = async () => {
    if (!monitor) return;
    setSavingProctoring(true);
    try {
      const updated = await adminAssessmentsService.update(monitor.assignment.id, {
        proctoring: editProctoring,
      });
      setMonitor((prev) => (prev ? { ...prev, assignment: updated } : prev));
      pushToast('Proctoring rules saved for this assessment', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save proctoring rules', 'error');
    } finally {
      setSavingProctoring(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!monitor) return;
    if (editMode === AssignmentMode.MULTI_ROUND && editRounds.length === 0) {
      pushToast('Select at least one round', 'error');
      return;
    }
    setSavingSettings(true);
    try {
      await adminAssessmentsService.update(monitor.assignment.id, {
        title: editTitle.trim(),
        mode: editMode,
        roundType: editMode === AssignmentMode.SINGLE ? editRounds[0] : undefined,
        rounds: editMode === AssignmentMode.FULL_MOCK ? [...SOLO_ROUNDS] : editRounds,
        startWindow: new Date(editStartWindow).toISOString(),
        endWindow: new Date(editEndWindow).toISOString(),
        attemptLimit: Number(editAttemptLimit) || 1,
        doubleEvaluation: editDoubleEval,
      });
      pushToast('Assessment settings updated', 'success');
      await loadMonitor();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save settings', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleExport = async (format: 'excel' | 'csv' | 'pdf') => {
    setExportingFormat(format);
    try {
      await adminAssessmentsService.exportAssessment(params.id, format);
      pushToast(`Downloaded ${format.toUpperCase()} report with full student details`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : `Failed to export ${format}`, 'error');
    } finally {
      setExportingFormat(null);
    }
  };

  const filteredStudents = useMemo(() => {
    if (!monitor) return [];
    const q = studentSearch.trim().toLowerCase();
    return monitor.students.filter((s) => {
      if (studentStatusFilter !== 'ALL' && s.status !== studentStatusFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.rollNumber ?? '').toLowerCase().includes(q) ||
        (s.skills ?? []).some((sk) => sk.toLowerCase().includes(q))
      );
    });
  }, [monitor, studentSearch, studentStatusFilter]);

  const topCandidate = useMemo(() => {
    if (!monitor) return null;
    const scored = monitor.students.filter((s) => s.scorePct !== undefined);
    if (scored.length === 0) return null;
    return scored.reduce((best, cur) =>
      (cur.scorePct ?? 0) > (best.scorePct ?? 0) ? cur : best
    );
  }, [monitor]);

  const evalStudentsFiltered = useMemo(() => {
    if (!monitor) return [];
    const q = studentSearch.trim().toLowerCase();
    return monitor.students.filter((s) => {
      const hasR1Attempt = s.roundScores.some(
        (r) =>
          r.roundType === RoundType.COMMUNICATION &&
          Boolean(r.attemptId) &&
          r.status !== 'NOT_STARTED'
      );
      if (evalStudentFilter === 'PENDING' && s.pendingEvalCount <= 0) return false;
      if (evalStudentFilter === 'ATTEMPTED' && !hasR1Attempt) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.rollNumber ?? '').toLowerCase().includes(q)
      );
    });
  }, [monitor, evalStudentFilter, studentSearch]);

  const inspectedStudent = useMemo(() => {
    if (!inspectTarget) return null;
    return (
      monitor?.students.find((s) => s.studentId === inspectTarget.student.studentId) ??
      inspectTarget.student
    );
  }, [inspectTarget, monitor]);

  if (loading || !monitor) {
    return (
      <AdminSidebarLayout
        title="Manage Assessment"
        subtitle="Loading assessment cohorts, question assignments, and monitoring status..."
      >
        <DashboardSkeleton accent="teal" metricCount={4} hasChart={false} hasTable />
      </AdminSidebarLayout>
    );
  }

  const { assignment, batch } = monitor;
  const now = Date.now();
  const isClosed = now > new Date(assignment.endWindow).getTime();
  const isUpcoming = now < new Date(assignment.startWindow).getTime();

  return (
    <AdminSidebarLayout
      title={`Manage: ${assignment.title}`}
      subtitle={`${batch.orgName ?? ''} · ${batch.deptName ?? ''} · Batch ${batch.name}`}
    >
      <div className="space-y-6">
        {/* Top Context Banner */}
        <Card className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Link
              href="/assessments"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Assessments
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-extrabold tracking-tight text-zinc-950 dark:text-white">
                {assignment.title}
              </h2>
              <Badge tone="info">{assignment.mode}</Badge>
              <Badge tone={isClosed ? 'neutral' : isUpcoming ? 'warning' : 'success'}>
                {isClosed ? 'Window Closed' : isUpcoming ? 'Upcoming' : 'Live Now'}
              </Badge>
              <Badge
                tone={
                  assignment.proctoring
                    ? assignment.proctoring.enabled
                      ? 'success'
                      : 'warning'
                    : 'neutral'
                }
              >
                {assignment.proctoring
                  ? assignment.proctoring.enabled
                    ? `Proctoring: ${assignment.proctoring.maxViolations} violations max`
                    : 'Proctoring: Disabled'
                  : 'Proctoring: Global Round Default'}
              </Badge>
            </div>
            <p className="text-xs text-zinc-500">
              Batch: <span className="font-semibold">{batch.name}</span> ({monitor.totalStudents}{' '}
              students) · Window: {new Date(assignment.startWindow).toLocaleString()} →{' '}
              {new Date(assignment.endWindow).toLocaleString()}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              loading={exportingFormat === 'excel'}
              onClick={() => handleExport('excel')}
            >
              <Download className="h-3.5 w-3.5" />
              Export Excel
            </Button>
            <Button
              size="sm"
              variant="outline"
              loading={exportingFormat === 'csv'}
              onClick={() => handleExport('csv')}
            >
              CSV
            </Button>
            <Button
              size="sm"
              variant="outline"
              loading={exportingFormat === 'pdf'}
              onClick={() => handleExport('pdf')}
            >
              PDF
            </Button>
            <Button size="sm" variant="outline" onClick={() => handleQuickWindowAction('EXTEND_24H')}>
              <Clock className="h-3.5 w-3.5" />
              Extend +24h
            </Button>
            {!isClosed && (
              <Button size="sm" variant="danger" onClick={() => handleQuickWindowAction('CLOSE_NOW')}>
                Close Window
              </Button>
            )}
          </div>
        </Card>

        {/* Tab Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 overflow-x-auto pb-1">
          <SegmentedControl
            value={tab}
            onChange={setTab}
            options={[
              { value: 'questions', label: 'Assign Questions' },
              {
                value: 'scores',
                label: 'Scores & Results',
                badge: `${monitor.completedCount}/${monitor.totalStudents}`,
              },
              {
                value: 'evaluate',
                label: 'Evaluate',
                badge: monitor.pendingEvalCount > 0 ? String(monitor.pendingEvalCount) : undefined,
              },
              { value: 'proctoring', label: 'Proctoring' },
              {
                value: 'monitor',
                label: 'Live Monitor',
                badge: `${monitor.startedStudents}/${monitor.totalStudents}`,
              },
              { value: 'settings', label: 'Schedule & Rounds' },
            ]}
          />
        </div>

        {/* ================= TAB 1: ASSIGN QUESTIONS PER ROUND ================= */}
        {tab === 'questions' && (
          <div className="space-y-4">
            <Card className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {assessmentRounds
                  .filter((rt) => rt !== RoundType.GROUP_DISCUSSION)
                  .map((rt) => {
                  const cnt = (roundQuestionMap[String(rt)] ?? []).length;
                  const active = activeRound === rt;
                  return (
                    <button
                      key={rt}
                      type="button"
                      onClick={() => setActiveRound(rt)}
                      className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition-all ${
                        active
                          ? 'border-teal-500 bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300'
                          : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
                      }`}
                    >
                      <span>
                        R{rt} · {ROUND_LABELS[rt]}
                      </span>
                      <Badge tone={cnt > 0 ? 'success' : 'neutral'}>
                        {cnt > 0 ? `${cnt} pinned` : 'Auto'}
                      </Badge>
                    </button>
                  );
                })}
              </div>

              <Button variant="secondary" loading={savingQuestions} onClick={handleSaveQuestions}>
                <Save className="h-4 w-4" />
                Save Question Assignment
              </Button>
            </Card>

            <div className="grid gap-6 lg:grid-cols-12">
              {/* Left: Assigned Questions for Selected Round */}
              <Card className="space-y-4 lg:col-span-5">
                <div className="flex items-center justify-between border-b border-zinc-100 pb-3 dark:border-zinc-800">
                  <div>
                    <h2 className="text-sm font-bold">
                      Assigned for R{activeRound} ({assignedForActiveRound.length})
                    </h2>
                    <p className="text-xs text-zinc-500">
                      {assignedForActiveRound.length === 0
                        ? 'Auto mode: random active questions from R' + activeRound + ' pool.'
                        : 'Students receive these exact questions in order.'}
                    </p>
                  </div>
                  {assignedForActiveRound.length > 0 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setRoundQuestionMap((prev) => ({
                          ...prev,
                          [String(activeRound)]: [],
                        }))
                      }
                    >
                      Clear
                    </Button>
                  )}
                </div>

                {assignedForActiveRound.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-zinc-200 p-8 text-center text-xs text-zinc-500 dark:border-zinc-800">
                    No pinned questions for Round {activeRound}. Click <strong>+ Assign</strong> on
                    any question from the Question Bank on the right.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {assignedForActiveRound.map((qId, idx) => {
                      const q = allAssignedDetails.get(qId);
                      return (
                        <div
                          key={qId}
                          className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50/70 px-3 py-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-950/60"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-teal-600 font-mono text-[11px] font-bold text-white">
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-zinc-900 dark:text-white">
                                {q?.title ?? `Question ${qId.slice(-6)}`}
                              </p>
                              {q && (
                                <p className="text-[11px] text-zinc-500">
                                  {q.subType} · {q.difficulty} · {q.marks}m
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              aria-label="Move question up"
                              onClick={() => moveAssignedQuestion(idx, -1)}
                              disabled={idx === 0}
                              className="rounded p-1 text-zinc-500 hover:bg-zinc-200 disabled:opacity-30 dark:hover:bg-zinc-800"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="Move question down"
                              onClick={() => moveAssignedQuestion(idx, 1)}
                              disabled={idx === assignedForActiveRound.length - 1}
                              className="rounded p-1 text-zinc-500 hover:bg-zinc-200 disabled:opacity-30 dark:hover:bg-zinc-800"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="Unassign question"
                              onClick={() => toggleAssignQuestion(qId)}
                              className="rounded p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>

              {/* Right: Question Bank Pool Picker */}
              <Card className="space-y-4 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3 dark:border-zinc-800">
                  <div>
                    <h2 className="text-sm font-bold">
                      Question Bank Pool (R{activeRound}: {ROUND_LABELS[activeRound]})
                    </h2>
                    <p className="text-xs text-zinc-500">
                      Pick questions to pin to this round
                    </p>
                  </div>
                  <Link href="/questions">
                    <Button size="sm" variant="outline">
                      Open Question Bank
                    </Button>
                  </Link>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Input
                    placeholder="Search title or topic..."
                    value={qSearch}
                    onChange={(e) => setQSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') loadRoundQuestions();
                    }}
                    className="w-56"
                  />
                  <Select
                    value={qDiff}
                    onChange={(e) => setQDiff(e.target.value)}
                    className="w-36"
                  >
                    <option value="">All Difficulty</option>
                    {Object.values(DifficultyLevel).map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </Select>
                  <Button size="sm" variant="outline" onClick={loadRoundQuestions}>
                    Search
                  </Button>
                </div>

                <div className="max-h-[460px] space-y-2 overflow-y-auto pr-1">
                  {roundPool.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-zinc-200 p-8 text-center text-xs text-zinc-500 dark:border-zinc-800">
                      No active questions found for Round {activeRound}. Create one in Question
                      Bank first.
                    </p>
                  ) : (
                    roundPool.map((q) => {
                      const isAssigned = assignedForActiveRound.includes(q.id);
                      return (
                        <div
                          key={q.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200/90 p-3 dark:border-zinc-800"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-sm font-semibold text-zinc-950 dark:text-white">
                                {q.title}
                              </span>
                              <Badge tone="neutral">{q.subType}</Badge>
                              <Badge
                                tone={
                                  q.difficulty === DifficultyLevel.HARD
                                    ? 'danger'
                                    : q.difficulty === DifficultyLevel.MEDIUM
                                      ? 'warning'
                                      : 'success'
                                }
                              >
                                {q.difficulty}
                              </Badge>
                            </div>
                            <p className="mt-1 line-clamp-1 text-xs text-zinc-500">{q.prompt}</p>
                          </div>

                          <Button
                            size="sm"
                            variant={isAssigned ? 'outline' : 'secondary'}
                            onClick={() => toggleAssignQuestion(q.id)}
                          >
                            {isAssigned ? 'Assigned ✓' : '+ Assign'}
                          </Button>
                        </div>
                      );
                    })
                  )}
                </div>
              </Card>
            </div>
          </div>
        )}

        {/* ================= TAB 2: SCORES, ROUND BREAKDOWN & FULL EXPORT ================= */}
        {tab === 'scores' && (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <MetricTile
                label="Participants"
                value={`${monitor.startedStudents} / ${monitor.totalStudents}`}
                icon={<Users className="h-4 w-4" />}
              />
              <MetricTile
                label="Completed"
                value={monitor.completedCount}
                tone="teal"
                icon={<CheckCircle2 className="h-4 w-4" />}
              />
              <MetricTile
                label="Batch Average"
                value={`${monitor.avgScorePct}%`}
                tone="brand"
                icon={<TrendingUp className="h-4 w-4" />}
              />
              <MetricTile
                label="Top Total Score"
                value={
                  topCandidate && topCandidate.scorePct !== undefined
                    ? `${topCandidate.totalScore}/${topCandidate.totalMaxScore} (${topCandidate.scorePct}%)`
                    : '—'
                }
                tone="teal"
                icon={<Award className="h-4 w-4" />}
              />
              <MetricTile
                label="Pending Eval"
                value={monitor.pendingEvalCount}
                tone={monitor.pendingEvalCount > 0 ? 'amber' : 'default'}
                icon={<ClipboardCheck className="h-4 w-4" />}
              />
            </div>

            <Card className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <Input
                  placeholder="Search name, roll, email, skill..."
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  className="w-64"
                />
                <Select
                  value={studentStatusFilter}
                  onChange={(e) => setStudentStatusFilter(e.target.value as StudentFilter)}
                  className="w-40"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="NOT_STARTED">Not Started</option>
                </Select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  loading={exportingFormat === 'excel'}
                  onClick={() => handleExport('excel')}
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Excel (All Details)
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  loading={exportingFormat === 'csv'}
                  onClick={() => handleExport('csv')}
                >
                  Export CSV
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  loading={exportingFormat === 'pdf'}
                  onClick={() => handleExport('pdf')}
                >
                  Export PDF
                </Button>
              </div>
            </Card>

            <DataTable
              data={filteredStudents}
              rowKey={(s) => s.studentId}
              emptyMessage="No students matched the selected filter."
              columns={[
                {
                  key: 'sno',
                  header: 'S.No',
                  className:
                    'w-14 whitespace-nowrap font-mono text-xs font-semibold text-zinc-600 dark:text-zinc-400 tabular-nums',
                  render: (_s, index) => index + 1,
                },
                {
                  key: 'rollNo',
                  header: 'Roll No',
                  className: 'whitespace-nowrap',
                  render: (s) =>
                    s.rollNumber ? (
                      <span className="inline-block rounded-md bg-zinc-100 px-2 py-0.5 font-mono text-xs font-semibold text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
                        {s.rollNumber}
                      </span>
                    ) : (
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">—</span>
                    ),
                },
                {
                  key: 'studentName',
                  header: 'Student Name',
                  className: 'min-w-[180px]',
                  render: (s) => (
                    <div className="space-y-0.5">
                      <p className="font-semibold text-zinc-950 dark:text-white">{s.name}</p>
                      <p className="text-xs text-zinc-600 dark:text-zinc-400">
                        {s.email}
                        {s.year ? ` · Year ${s.year}` : ''}
                      </p>
                    </div>
                  ),
                },
                ...scoreRounds.map((rt) => ({
                  key: `round-${rt}`,
                  header: `Round ${rt} Score`,
                  className: 'whitespace-nowrap',
                  render: (s: AssessmentStudentStatusDTO) => {
                    const rs = s.roundScores.find((r) => r.roundType === rt);
                    if (!rs || !rs.attemptId || rs.status === 'NOT_STARTED') {
                      return (
                        <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                          —
                        </span>
                      );
                    }
                    const isPending = rs.pendingEvalCount > 0;
                    const isOverridden = rs.overriddenScore !== undefined;
                    const pct = rs.pct ?? 0;
                    return (
                      <button
                        type="button"
                        title={`${ROUND_LABELS[rt]} — Click to inspect / evaluate`}
                        onClick={() => setInspectTarget({ student: s, roundType: rt })}
                        className={`inline-flex flex-col items-start gap-0.5 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-all hover:shadow-sm ${
                          rs.status === 'IN_PROGRESS'
                            ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200'
                            : pct >= 60
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200'
                              : 'border-zinc-200 bg-white text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200'
                        }`}
                      >
                        {rs.status === 'IN_PROGRESS' ? (
                          <span className="font-semibold">Live</span>
                        ) : (
                          <span className="font-mono font-semibold">
                            {rs.finalScore ?? 0}/{rs.maxPossibleScore ?? 0}{' '}
                            <span className="font-sans text-[11px] font-medium opacity-80">
                              ({pct}%)
                            </span>
                          </span>
                        )}
                        {(isPending || isOverridden) && (
                          <span className="flex items-center gap-1">
                            {isPending && (
                              <span className="rounded bg-amber-200/80 px-1 text-[9px] font-semibold text-amber-900 dark:bg-amber-900/60 dark:text-amber-100">
                                Pending
                              </span>
                            )}
                            {isOverridden && (
                              <span className="rounded bg-blue-200/80 px-1 text-[9px] font-semibold text-blue-900 dark:bg-blue-900/60 dark:text-blue-100">
                                Adj
                              </span>
                            )}
                          </span>
                        )}
                      </button>
                    );
                  },
                })),
                {
                  key: 'totalScore',
                  header: 'Total Score',
                  className: 'whitespace-nowrap',
                  render: (s) => (
                    <div className="space-y-1">
                      {s.scorePct !== undefined ? (
                        <>
                          <div className="flex items-center gap-1.5">
                            <Badge
                              tone={
                                s.scorePct >= 60
                                  ? 'success'
                                  : s.scorePct >= 40
                                    ? 'warning'
                                    : 'danger'
                              }
                            >
                              {s.scorePct}%
                            </Badge>
                            <span className="font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100">
                              {s.totalScore} / {s.totalMaxScore}
                            </span>
                          </div>
                          {s.pendingEvalCount > 0 && (
                            <Badge tone="warning">{s.pendingEvalCount} eval pending</Badge>
                          )}
                        </>
                      ) : (
                        <Badge tone="neutral">{s.status}</Badge>
                      )}
                      {s.violationsCount > 0 && (
                        <div>
                          <Badge tone="danger">{s.violationsCount} flag(s)</Badge>
                        </div>
                      )}
                    </div>
                  ),
                },
                {
                  key: 'action',
                  header: 'Action',
                  className: 'whitespace-nowrap',
                  render: (s) =>
                    s.roundScores.some((r) => r.attemptId) ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setInspectTarget({ student: s })}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Inspect / Evaluate
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setRollbackStudent(s)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Rollback
                        </Button>
                      </div>
                    ) : (
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">
                        Not attempted
                      </span>
                    ),
                },
              ]}
            />
          </div>
        )}

        {/* ================= TAB 3: EVALUATE CANDIDATES ================= */}
        {tab === 'evaluate' && (
          <div className="space-y-4">
            <Card className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-zinc-950 dark:text-white">
                    Round 1 Student Evaluations (Speaking &amp; Writing)
                  </h2>
                  {monitor.pendingEvalCount > 0 && (
                    <Badge tone="warning">{monitor.pendingEvalCount} pending R1 task(s)</Badge>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Select a candidate and click <strong>Evaluate</strong> to grade their Round 1 Speaking recordings and Writing responses.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Input
                  placeholder="Search student, roll, email..."
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  className="w-56"
                />
                <SegmentedControl
                  value={evalStudentFilter}
                  onChange={setEvalStudentFilter}
                  options={[
                    {
                      value: 'ALL',
                      label: 'All Students',
                      badge: String(monitor.students.length),
                    },
                    {
                      value: 'PENDING',
                      label: 'Needs Grading',
                      badge: String(monitor.students.filter((s) => s.pendingEvalCount > 0).length),
                    },
                    {
                      value: 'ATTEMPTED',
                      label: 'R1 Attempted',
                      badge: String(
                        monitor.students.filter((s) =>
                          s.roundScores.some(
                            (r) =>
                              r.roundType === RoundType.COMMUNICATION &&
                              Boolean(r.attemptId) &&
                              r.status !== 'NOT_STARTED'
                          )
                        ).length
                      ),
                    },
                  ]}
                />
              </div>
            </Card>

            <DataTable
              data={evalStudentsFiltered}
              rowKey={(s) => s.studentId}
              emptyMessage="No students matched the selected filter."
              columns={[
                {
                  key: 'student',
                  header: 'Student',
                  render: (s) => {
                    const initials = s.name
                      .split(/\s+/)
                      .map((p) => p[0] ?? '')
                      .join('')
                      .slice(0, 2)
                      .toUpperCase();
                    return (
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-50 text-xs font-bold text-teal-700 ring-1 ring-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:ring-teal-900">
                          {initials || 'ST'}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-semibold text-zinc-950 dark:text-white">{s.name}</p>
                            {s.rollNumber && (
                              <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                                {s.rollNumber}
                              </span>
                            )}
                            {s.year && (
                              <span className="text-[11px] text-zinc-500">Year {s.year}</span>
                            )}
                          </div>
                          <p className="truncate text-xs text-zinc-500">{s.email}</p>
                        </div>
                      </div>
                    );
                  },
                },
                {
                  key: 'evalStatus',
                  header: 'Round 1 Status',
                  render: (s) => {
                    const r1 = s.roundScores.find((r) => r.roundType === RoundType.COMMUNICATION);
                    const hasR1 = Boolean(r1?.attemptId && r1.status !== 'NOT_STARTED');
                    if (s.pendingEvalCount > 0) {
                      return (
                        <Badge tone="warning">
                          {s.pendingEvalCount} Pending R1 Rubric(s)
                        </Badge>
                      );
                    }
                    if (!hasR1) {
                      return <Badge tone="neutral">No R1 Attempt</Badge>;
                    }
                    return (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="success">
                          {r1?.status === 'IN_PROGRESS' ? 'R1 In Progress' : 'R1 Evaluated'}
                        </Badge>
                        {r1?.overriddenScore !== undefined && <Badge tone="info">Adjusted</Badge>}
                      </div>
                    );
                  },
                },
                {
                  key: 'scoreAndRounds',
                  header: 'Round 1 Score',
                  render: (s) => {
                    const r1 = s.roundScores.find((r) => r.roundType === RoundType.COMMUNICATION);
                    if (!r1 || !r1.attemptId || r1.status === 'NOT_STARTED') {
                      return <span className="text-xs text-zinc-400">No R1 submission yet</span>;
                    }
                    return (
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-zinc-950 dark:text-white">
                          {r1.finalScore ?? 0} / {r1.maxPossibleScore ?? 0}
                        </span>
                        <Badge tone={(r1.pct ?? 0) >= 60 ? 'success' : 'info'}>
                          {r1.pct ?? 0}%
                        </Badge>
                      </div>
                    );
                  },
                },
                {
                  key: 'evaluateAction',
                  header: 'Action',
                  render: (s) => {
                    const r1 = s.roundScores.find((r) => r.roundType === RoundType.COMMUNICATION);
                    const hasR1 = Boolean(r1?.attemptId && r1.status !== 'NOT_STARTED');
                    return (
                      <Button
                        size="sm"
                        variant={s.pendingEvalCount > 0 ? 'secondary' : 'outline'}
                        disabled={!hasR1}
                        onClick={() =>
                          setInspectTarget({
                            student: s,
                            roundType: RoundType.COMMUNICATION,
                            r1Only: true,
                          })
                        }
                      >
                        <ClipboardCheck className="h-3.5 w-3.5" />
                        {s.pendingEvalCount > 0
                          ? `Evaluate (${s.pendingEvalCount})`
                          : hasR1
                            ? 'Evaluate'
                            : 'No R1 Attempt'}
                      </Button>
                    );
                  },
                },
              ]}
            />
          </div>
        )}

        {/* ================= TAB 4: PROCTORING FOR THIS ASSESSMENT ONLY ================= */}
        {tab === 'proctoring' && (
          <Card className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-4 dark:border-zinc-800">
              <div>
                <h2 className="text-base font-bold text-zinc-950 dark:text-white">
                  Assessment Proctoring Controls
                </h2>
                <p className="text-xs text-zinc-500">
                  Enforce fullscreen, block copy/paste, and set violation limits for{' '}
                  <span className="font-semibold text-zinc-700 dark:text-zinc-200">
                    {assignment.title}
                  </span>{' '}
                  only.
                </p>
              </div>
              <Button variant="secondary" loading={savingProctoring} onClick={handleSaveProctoring}>
                <Save className="h-4 w-4" />
                Save Proctoring Policy
              </Button>
            </div>

            <AssessmentProctoringForm value={editProctoring} onChange={setEditProctoring} />
          </Card>
        )}

        {/* ================= TAB 3: LIVE MONITOR & SUBMISSIONS ================= */}
        {tab === 'monitor' && (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <MetricTile
                label="Batch Students"
                value={monitor.totalStudents}
                icon={<Users className="h-4 w-4" />}
              />
              <MetricTile
                label="In Progress"
                value={monitor.inProgressCount}
                tone="amber"
                icon={<Activity className="h-4 w-4" />}
              />
              <MetricTile
                label="Completed"
                value={monitor.completedCount}
                tone="teal"
                icon={<CheckCircle2 className="h-4 w-4" />}
              />
              <MetricTile
                label="Avg Score"
                value={`${monitor.avgScorePct}%`}
                tone="brand"
                icon={<TrendingUp className="h-4 w-4" />}
              />
              <MetricTile
                label="Proctoring Flags"
                value={monitor.totalViolations}
                tone={monitor.totalViolations > 0 ? 'rose' : 'default'}
                icon={<ShieldAlert className="h-4 w-4" />}
              />
            </div>

            <Card className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <Input
                  placeholder="Search student name, roll, email..."
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  className="w-60"
                />
                <Select
                  value={studentStatusFilter}
                  onChange={(e) => setStudentStatusFilter(e.target.value as StudentFilter)}
                  className="w-40"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="NOT_STARTED">Not Started</option>
                </Select>
              </div>

              <div className="flex items-center gap-3">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-300">
                  <input
                    type="checkbox"
                    checked={autoRefresh}
                    onChange={(e) => setAutoRefresh(e.target.checked)}
                    className="h-4 w-4 rounded accent-teal-600"
                  />
                  Auto-refresh (10s)
                </label>
                <Button size="sm" variant="outline" onClick={loadMonitor}>
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh
                </Button>
              </div>
            </Card>

            <DataTable
              data={filteredStudents}
              rowKey={(s) => s.studentId}
              emptyMessage="No students matched the selected filter."
              columns={[
                {
                  key: 'student',
                  header: 'Student',
                  render: (s) => (
                    <div>
                      <p className="font-semibold text-zinc-950 dark:text-white">{s.name}</p>
                      <p className="text-xs text-zinc-500">
                        {s.email} {s.rollNumber ? `· ${s.rollNumber}` : ''}
                      </p>
                    </div>
                  ),
                },
                {
                  key: 'status',
                  header: 'Progress',
                  render: (s) => (
                    <div className="space-y-1">
                      <Badge
                        tone={
                          s.status === 'COMPLETED'
                            ? 'success'
                            : s.status === 'IN_PROGRESS'
                              ? 'warning'
                              : 'neutral'
                        }
                      >
                        {s.status}
                      </Badge>
                      {s.currentRound && (
                        <p className="font-mono text-[11px] text-zinc-500">
                          Round R{s.currentRound} · {s.attemptsUsed}/{assignment.attemptLimit} tries
                        </p>
                      )}
                    </div>
                  ),
                },
                {
                  key: 'score',
                  header: 'Total Score',
                  render: (s) =>
                    s.scorePct !== undefined ? (
                      <div>
                        <Badge tone={s.scorePct >= 60 ? 'success' : 'info'}>{s.scorePct}%</Badge>
                        <p className="mt-0.5 font-mono text-[11px] text-zinc-500">
                          {s.totalScore} / {s.totalMaxScore}
                        </p>
                      </div>
                    ) : (
                      <span className="text-xs text-zinc-400">—</span>
                    ),
                },
                {
                  key: 'violations',
                  header: 'Proctoring',
                  render: (s) => (
                    <Badge tone={s.violationsCount > 0 ? 'danger' : 'neutral'}>
                      {s.violationsCount} flag(s)
                    </Badge>
                  ),
                },
                {
                  key: 'timing',
                  header: 'Activity',
                  render: (s) => (
                    <div className="text-[11px] text-zinc-500">
                      <p>{s.startedAt ? `Started ${new Date(s.startedAt).toLocaleString()}` : 'Not started'}</p>
                      {s.submittedAt && (
                        <p>Done {new Date(s.submittedAt).toLocaleString()}</p>
                      )}
                    </div>
                  ),
                },
                {
                  key: 'actions',
                  header: 'Control',
                  render: (s) => {
                    const hasAnyAttempt = Boolean(
                      s.latestAttemptId || s.roundScores.some((r) => r.attemptId)
                    );
                    return (
                      <div className="flex flex-wrap items-center gap-2">
                        {hasAnyAttempt && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setInspectTarget({ student: s })}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Evaluate
                          </Button>
                        )}
                        {hasAnyAttempt && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setRollbackStudent(s)}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Rollback
                          </Button>
                        )}
                        {s.latestAttemptId && s.status === 'IN_PROGRESS' && (
                          <Button
                            size="sm"
                            variant="danger"
                            loading={forcingId === s.latestAttemptId}
                            onClick={() => handleForceSubmit(s.latestAttemptId!)}
                          >
                            Force Submit
                          </Button>
                        )}
                        {!hasAnyAttempt && <span className="text-xs text-zinc-400">—</span>}
                      </div>
                    );
                  },
                },
              ]}
            />
          </div>
        )}

        {/* ================= TAB 3: MANAGE SETTINGS & ROUNDS ================= */}
        {tab === 'settings' && (
          <Card>
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <h2 className="text-base font-bold">Manage Assessment Configuration</h2>

              <FormField label="Assessment Title" htmlFor="m-title" required>
                <Input
                  id="m-title"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  required
                />
              </FormField>

              <div className="space-y-2">
                <label className="block text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  Mode
                </label>
                <SegmentedControl
                  value={editMode}
                  onChange={(m) => setEditMode(m)}
                  options={[
                    { value: AssignmentMode.MULTI_ROUND, label: 'Multi-Round' },
                    { value: AssignmentMode.FULL_MOCK, label: 'Full Mock' },
                    { value: AssignmentMode.SINGLE, label: 'Single Round' },
                  ]}
                />
              </div>

              {editMode !== AssignmentMode.FULL_MOCK && (
                <div className="space-y-3 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
                  <p className="text-xs font-bold">Included Rounds ({editRounds.length})</p>
                  <div className="flex flex-wrap gap-1.5">
                    {SOLO_ROUNDS.map((rt) => {
                      const active = editRounds.includes(rt);
                      return (
                        <button
                          key={rt}
                          type="button"
                          onClick={() => {
                            if (editMode === AssignmentMode.SINGLE) {
                              setEditRounds([rt]);
                              return;
                            }
                            setEditRounds((prev) =>
                              active ? prev.filter((r) => r !== rt) : [...prev, rt]
                            );
                          }}
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                            active
                              ? 'border-teal-500 bg-teal-50 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300'
                              : 'border-zinc-200 bg-white text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}R{rt} · {ROUND_LABELS[rt]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-3">
                <FormField label="Start Window" htmlFor="m-start" required>
                  <Input
                    id="m-start"
                    type="datetime-local"
                    value={editStartWindow}
                    onChange={(e) => setEditStartWindow(e.target.value)}
                    required
                  />
                </FormField>
                <FormField label="End Window" htmlFor="m-end" required>
                  <Input
                    id="m-end"
                    type="datetime-local"
                    value={editEndWindow}
                    onChange={(e) => setEditEndWindow(e.target.value)}
                    required
                  />
                </FormField>
                <FormField label="Attempt Limit" htmlFor="m-limit" required>
                  <Input
                    id="m-limit"
                    type="number"
                    min={1}
                    max={20}
                    value={editAttemptLimit}
                    onChange={(e) => setEditAttemptLimit(e.target.value)}
                    required
                  />
                </FormField>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={editDoubleEval}
                  onChange={(e) => setEditDoubleEval(e.target.checked)}
                  className="h-4 w-4 rounded accent-teal-600"
                />
                Require Double Faculty Evaluation (R1 Speaking & Writing)
              </label>

              <div className="flex justify-end">
                <Button type="submit" variant="secondary" loading={savingSettings}>
                  Save Assessment Changes
                </Button>
              </div>
            </form>
          </Card>
        )}
      </div>

      <CandidateInspectModal
        open={Boolean(inspectTarget)}
        onClose={() => setInspectTarget(null)}
        student={inspectedStudent}
        initialRoundType={inspectTarget?.roundType}
        r1Only={inspectTarget?.r1Only}
        onUpdated={loadMonitor}
      />

      <RollbackAttemptModal
        open={Boolean(rollbackStudent)}
        onClose={() => setRollbackStudent(null)}
        assignmentId={assignment.id}
        assignmentTitle={assignment.title}
        isWindowClosed={isClosed}
        student={rollbackStudent}
        onRolledBack={loadMonitor}
      />
    </AdminSidebarLayout>
  );
}

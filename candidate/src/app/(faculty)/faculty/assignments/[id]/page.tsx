'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Activity,
  ArrowLeft,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  Users,
} from 'lucide-react';
import { AssessmentMonitorDTO, AssessmentStudentStatusDTO, ROUND_LABELS, RoundType } from '@mock/types';
import {
  Badge,
  Button,
  Card,
  DashboardSkeleton,
  DataTable,
  Input,
  MetricTile,
  SegmentedControl,
  Select,
  useToast,
} from '@mock/ui';
import { FacultyInspectModal } from '@/components/organisms/faculty/FacultyInspectModal';
import { PortalShellLayout } from '@/components/templates/PortalShellLayout';
import { assignmentService } from '@/services/assignment.service';

type FacultyTab = 'evaluate' | 'scores' | 'monitor';
type EvalStudentFilter = 'ALL' | 'PENDING' | 'ATTEMPTED';
type StudentFilter = 'ALL' | 'IN_PROGRESS' | 'COMPLETED' | 'NOT_STARTED';

export default function FacultyManageAssignmentPage() {
  const params = useParams<{ id: string }>();
  const { pushToast } = useToast();

  const [tab, setTab] = useState<FacultyTab>('evaluate');
  const [monitor, setMonitor] = useState<AssessmentMonitorDTO | null>(null);
  const [loading, setLoading] = useState(true);

  const [studentSearch, setStudentSearch] = useState('');
  const [evalStudentFilter, setEvalStudentFilter] = useState<EvalStudentFilter>('ALL');
  const [studentStatusFilter, setStudentStatusFilter] = useState<StudentFilter>('ALL');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [exportingFormat, setExportingFormat] = useState<'excel' | 'csv' | 'pdf' | null>(null);

  const [inspectTarget, setInspectTarget] = useState<{
    student: AssessmentStudentStatusDTO;
    roundType?: RoundType;
    r1Only?: boolean;
  } | null>(null);

  const loadMonitor = useCallback(async () => {
    try {
      const data = await assignmentService.getFacultyMonitor(params.id);
      setMonitor(data);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load assessment monitor', 'error');
    } finally {
      setLoading(false);
    }
  }, [params.id, pushToast]);

  useEffect(() => {
    loadMonitor();
  }, [loadMonitor]);

  useEffect(() => {
    if (!autoRefresh || tab !== 'monitor') return;
    const timer = setInterval(() => {
      loadMonitor();
    }, 10000);
    return () => clearInterval(timer);
  }, [autoRefresh, tab, loadMonitor]);

  const handleExport = async (format: 'excel' | 'csv' | 'pdf') => {
    setExportingFormat(format);
    try {
      await assignmentService.exportFacultyAssessment(params.id, format);
      pushToast(`Downloaded ${format.toUpperCase()} report with full student details`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : `Failed to export ${format}`, 'error');
    } finally {
      setExportingFormat(null);
    }
  };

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
    return [
      RoundType.COMMUNICATION,
      RoundType.TECHNICAL,
      RoundType.DEBUGGING,
      RoundType.AI_CODING,
      RoundType.APTITUDE,
    ];
  }, [monitor]);

  const inspectedStudent = useMemo(() => {
    if (!inspectTarget) return null;
    return (
      monitor?.students.find((s) => s.studentId === inspectTarget.student.studentId) ??
      inspectTarget.student
    );
  }, [inspectTarget, monitor]);

  if (loading || !monitor) {
    return (
      <PortalShellLayout
        title="Manage Assessment"
        subtitle="Loading student evaluations, scores, and export reports..."
      >
        <DashboardSkeleton accent="brand" metricCount={4} hasChart={false} hasTable />
      </PortalShellLayout>
    );
  }

  const { assignment, batch } = monitor;
  const now = Date.now();
  const isClosed = now > new Date(assignment.endWindow).getTime();
  const isUpcoming = now < new Date(assignment.startWindow).getTime();

  return (
    <PortalShellLayout
      title={`Manage: ${assignment.title}`}
      subtitle={`${batch.orgName ? `${batch.orgName} · ` : ''}${batch.deptName ? `${batch.deptName} · ` : ''}Batch ${batch.name}`}
    >
      <div className="space-y-6">
        {/* Top Context Banner */}
        <Card className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Link
              href="/faculty/assignments"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Test Assignments
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-extrabold tracking-tight text-slate-950 dark:text-white">
                {assignment.title}
              </h2>
              <Badge tone="info">{assignment.mode}</Badge>
              <Badge tone={isClosed ? 'neutral' : isUpcoming ? 'warning' : 'success'}>
                {isClosed ? 'Window Closed' : isUpcoming ? 'Upcoming' : 'Live Now'}
              </Badge>
              {monitor.pendingEvalCount > 0 && (
                <Badge tone="warning">{monitor.pendingEvalCount} pending R1 eval(s)</Badge>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Batch: <span className="font-semibold">{batch.name}</span> ({monitor.totalStudents}{' '}
              students) · Window: {new Date(assignment.startWindow).toLocaleString()} →{' '}
              {new Date(assignment.endWindow).toLocaleString()}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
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
          </div>
        </Card>

        {/* Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 overflow-x-auto pb-1">
          <SegmentedControl
            value={tab}
            onChange={setTab}
            options={[
              {
                value: 'evaluate',
                label: 'Evaluate Students',
                badge: monitor.pendingEvalCount > 0 ? String(monitor.pendingEvalCount) : undefined,
              },
              {
                value: 'scores',
                label: 'Scores & Results',
                badge: `${monitor.completedCount}/${monitor.totalStudents}`,
              },
              {
                value: 'monitor',
                label: 'Live Monitor',
                badge: `${monitor.startedStudents}/${monitor.totalStudents}`,
              },
            ]}
          />
        </div>

        {/* ================= TAB 1: STUDENT-WISE EVALUATION ================= */}
        {tab === 'evaluate' && (
          <div className="space-y-4">
            <Card className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-slate-950 dark:text-white">
                    Round 1 Student Evaluations (Speaking &amp; Writing)
                  </h2>
                  {monitor.pendingEvalCount > 0 && (
                    <Badge tone="warning">{monitor.pendingEvalCount} pending R1 task(s)</Badge>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Click <strong>Evaluate</strong> beside a student to score their Round 1 Speaking recordings and Writing responses.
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
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-700 ring-1 ring-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:ring-indigo-900">
                          {initials || 'ST'}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-semibold text-slate-950 dark:text-white">{s.name}</p>
                            {s.rollNumber && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                {s.rollNumber}
                              </span>
                            )}
                            {s.year && (
                              <span className="text-[11px] text-slate-500">Year {s.year}</span>
                            )}
                          </div>
                          <p className="truncate text-xs text-slate-500">{s.email}</p>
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
                      return <span className="text-xs text-slate-400">No R1 submission yet</span>;
                    }
                    return (
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-950 dark:text-white">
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
                        variant={s.pendingEvalCount > 0 ? 'primary' : 'outline'}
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
                    'w-14 whitespace-nowrap font-mono text-xs font-semibold text-slate-600 dark:text-slate-400 tabular-nums',
                  render: (_s, index) => index + 1,
                },
                {
                  key: 'rollNo',
                  header: 'Roll No',
                  className: 'whitespace-nowrap',
                  render: (s) =>
                    s.rollNumber ? (
                      <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                        {s.rollNumber}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-500 dark:text-slate-400">—</span>
                    ),
                },
                {
                  key: 'studentName',
                  header: 'Student Name',
                  className: 'min-w-[180px]',
                  render: (s) => (
                    <div className="space-y-0.5">
                      <p className="font-semibold text-slate-950 dark:text-white">{s.name}</p>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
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
                        <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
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
                        title={`${ROUND_LABELS[rt]} — Click to view / evaluate`}
                        onClick={() => setInspectTarget({ student: s, roundType: rt })}
                        className={`inline-flex flex-col items-start gap-0.5 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-all hover:shadow-sm ${
                          rs.status === 'IN_PROGRESS'
                            ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200'
                            : pct >= 60
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200'
                              : 'border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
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
                            <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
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
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setInspectTarget({ student: s })}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Result / Evaluate
                      </Button>
                    ) : (
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Not attempted
                      </span>
                    ),
                },
              ]}
            />
          </div>
        )}

        {/* ================= TAB 3: LIVE MONITOR ================= */}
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
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={autoRefresh}
                    onChange={(e) => setAutoRefresh(e.target.checked)}
                    className="h-4 w-4 rounded accent-indigo-600"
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
                      <p className="font-semibold text-slate-950 dark:text-white">{s.name}</p>
                      <p className="text-xs text-slate-500">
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
                        <p className="font-mono text-[11px] text-slate-500">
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
                        <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                          {s.totalScore} / {s.totalMaxScore}
                        </p>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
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
                    <div className="text-[11px] text-slate-500">
                      <p>
                        {s.startedAt
                          ? `Started ${new Date(s.startedAt).toLocaleString()}`
                          : 'Not started'}
                      </p>
                      {s.submittedAt && <p>Done {new Date(s.submittedAt).toLocaleString()}</p>}
                    </div>
                  ),
                },
                {
                  key: 'actions',
                  header: 'Action',
                  render: (s) => {
                    const hasAnyAttempt = Boolean(
                      s.latestAttemptId || s.roundScores.some((r) => r.attemptId)
                    );
                    return hasAnyAttempt ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setInspectTarget({ student: s })}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Evaluate
                      </Button>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    );
                  },
                },
              ]}
            />
          </div>
        )}
      </div>

      <FacultyInspectModal
        open={Boolean(inspectTarget)}
        onClose={() => setInspectTarget(null)}
        student={inspectedStudent}
        initialRoundType={inspectTarget?.roundType}
        r1Only={inspectTarget?.r1Only}
        onUpdated={loadMonitor}
      />
    </PortalShellLayout>
  );
}

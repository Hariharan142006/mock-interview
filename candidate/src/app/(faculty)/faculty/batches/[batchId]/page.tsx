'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Activity,
  ArrowLeft,
  Award,
  Download,
  Eye,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import {
  FacultyBatchMonitorDTO,
  FacultyBatchStudentMonitorDTO,
  ROUND_LABELS,
  RoundType,
} from '@mock/types';
import {
  Badge,
  Button,
  Card,
  DashboardSkeleton,
  DataTable,
  Input,
  MetricTile,
  Modal,
  Select,
  useToast,
} from '@mock/ui';
import { PortalShellLayout } from '@/components/templates/PortalShellLayout';
import { analyticsService } from '@/services/analytics.service';
import { facultyBatchService } from '@/services/faculty.service';

export default function FacultyBatchMonitorPage() {
  const params = useParams<{ batchId: string }>();
  const { pushToast } = useToast();

  const [monitor, setMonitor] = useState<FacultyBatchMonitorDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'IN_TEST' | 'ATTEMPTED' | 'NOT_STARTED' | 'PENDING_EVAL' | 'FLAGGED'
  >('ALL');
  const [selectedStudent, setSelectedStudent] =
    useState<FacultyBatchStudentMonitorDTO | null>(null);

  const loadMonitor = useCallback(async () => {
    try {
      const data = await facultyBatchService.monitorBatchStudents(params.batchId);
      setMonitor(data);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load batch students', 'error');
    } finally {
      setLoading(false);
    }
  }, [params.batchId, pushToast]);

  useEffect(() => {
    loadMonitor();
  }, [loadMonitor]);

  useEffect(() => {
    if (!autoRefresh) return;
    const t = setInterval(() => {
      loadMonitor();
    }, 10000);
    return () => clearInterval(t);
  }, [autoRefresh, loadMonitor]);

  const filteredStudents = useMemo(() => {
    if (!monitor) return [];
    const q = search.trim().toLowerCase();
    return monitor.students.filter((st) => {
      if (q) {
        const match =
          st.name.toLowerCase().includes(q) ||
          st.email.toLowerCase().includes(q) ||
          (st.rollNumber ?? '').toLowerCase().includes(q);
        if (!match) return false;
      }

      if (statusFilter === 'IN_TEST') return Boolean(st.inProgressAttemptId);
      if (statusFilter === 'ATTEMPTED') return st.totalAttempts > 0;
      if (statusFilter === 'NOT_STARTED') return st.totalAttempts === 0;
      if (statusFilter === 'PENDING_EVAL') return st.pendingEvalCount > 0;
      if (statusFilter === 'FLAGGED') return st.violationsCount > 0;
      return true;
    });
  }, [monitor, search, statusFilter]);

  if (loading && !monitor) {
    return (
      <PortalShellLayout
        title="Batch Student Monitor"
        subtitle="Synchronizing real-time cohort telemetry and violations..."
      >
        <DashboardSkeleton accent="brand" metricCount={4} hasChart={false} hasTable />
      </PortalShellLayout>
    );
  }

  if (!monitor) {
    return (
      <PortalShellLayout title="Batch Student Monitor">
        <Card className="space-y-4 text-center">
          <p className="text-sm text-zinc-500">
            Unable to load batch monitoring data or you are not assigned to this batch.
          </p>
          <Link href="/faculty/batches">
            <Button variant="outline">
              <ArrowLeft className="h-4 w-4" />
              Back to Batches
            </Button>
          </Link>
        </Card>
      </PortalShellLayout>
    );
  }

  return (
    <PortalShellLayout
      title={`Monitor Batch: ${monitor.batch.name}`}
      subtitle={`${monitor.batch.orgName ?? ''} ${monitor.batch.deptName ? `• ${monitor.batch.deptName}` : ''} • ${monitor.batch.academicYear}`}
    >
      <div className="space-y-6">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/faculty/batches">
              <Button size="sm" variant="outline">
                <ArrowLeft className="h-4 w-4" />
                All Batches
              </Button>
            </Link>
            <Link href="/faculty/submissions">
              <Button size="sm" variant="ghost">
                Review Submissions
              </Button>
            </Link>
            <Link href="/faculty/evaluations">
              <Button size="sm" variant="ghost">
                R1 Eval Queue
              </Button>
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-zinc-800 dark:bg-zinc-900">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="h-3.5 w-3.5 accent-blue-600"
              />
              Live Sync (10s)
            </label>
            <Button size="sm" variant="outline" onClick={loadMonitor}>
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => analyticsService.downloadFacultyBatchExcel(monitor.batch.id)}
            >
              <Download className="h-3.5 w-3.5" />
              Excel
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => analyticsService.downloadFacultyBatchPdf(monitor.batch.id)}
            >
              <Download className="h-3.5 w-3.5" />
              PDF
            </Button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricTile
            label="Enrolled Students"
            value={monitor.totalStudents}
            hint={`${monitor.activeStudentsCount} attempted at least 1 round`}
            tone="brand"
            icon={<Users className="h-4 w-4" />}
          />
          <MetricTile
            label="Live In Test Now"
            value={monitor.inProgressCount}
            hint="Students actively taking rounds"
            tone="teal"
            icon={<Activity className="h-4 w-4" />}
          />
          <MetricTile
            label="Batch Avg Score"
            value={`${monitor.batchAvgPct}%`}
            hint="Across completed rounds"
            tone="amber"
            icon={<Award className="h-4 w-4" />}
          />
          <MetricTile
            label="Proctoring Flags"
            value={monitor.totalViolations}
            hint="Tab-switch / exit-fullscreen events"
            tone="rose"
            icon={<ShieldAlert className="h-4 w-4" />}
          />
        </div>

        {/* Filter Toolbar */}
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Input
              placeholder="Search student name, email, roll..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-60"
            />
            <Select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(
                  e.target.value as
                    | 'ALL'
                    | 'IN_TEST'
                    | 'ATTEMPTED'
                    | 'NOT_STARTED'
                    | 'PENDING_EVAL'
                    | 'FLAGGED'
                )
              }
              className="w-48"
            >
              <option value="ALL">All Students ({monitor.students.length})</option>
              <option value="IN_TEST">In Live Test ({monitor.inProgressCount})</option>
              <option value="ATTEMPTED">
                Has Attempts ({monitor.activeStudentsCount})
              </option>
              <option value="NOT_STARTED">
                Not Started ({monitor.totalStudents - monitor.activeStudentsCount})
              </option>
              <option value="PENDING_EVAL">Pending R1 Eval</option>
              <option value="FLAGGED">With Proctoring Flags</option>
            </Select>
          </div>
          <span className="text-xs text-zinc-500">
            Showing {filteredStudents.length} of {monitor.students.length} student(s)
          </span>
        </Card>

        {/* Per-Student Live Monitoring Table */}
        <DataTable
          data={filteredStudents}
          rowKey={(st) => st.id}
          emptyMessage="No students matched the selected filters."
          columns={[
            {
              key: 'student',
              header: 'Student',
              render: (st) => (
                <div>
                  <p className="font-semibold text-zinc-950 dark:text-white">{st.name}</p>
                  <p className="text-xs text-zinc-500">
                    {st.rollNumber ? `${st.rollNumber} · ` : ''}
                    {st.email}
                  </p>
                </div>
              ),
            },
            {
              key: 'live',
              header: 'Live Status',
              render: (st) => {
                if (st.inProgressAttemptId) {
                  return (
                    <Badge tone="warning">
                      Taking R{st.inProgressRound}
                    </Badge>
                  );
                }
                if (st.totalAttempts > 0) {
                  return <Badge tone="success">Active ({st.totalAttempts} runs)</Badge>;
                }
                return <Badge tone="neutral">Not Started</Badge>;
              },
            },
            {
              key: 'rounds',
              header: 'Round Scores',
              render: (st) => {
                const entries = Object.entries(st.roundScores).sort(
                  ([a], [b]) => Number(a) - Number(b)
                );
                if (entries.length === 0) {
                  return <span className="text-xs text-zinc-400">No attempts yet</span>;
                }
                return (
                  <div className="flex flex-wrap gap-1">
                    {entries.map(([r, info]) => (
                      <Badge
                        key={r}
                        tone={
                          info.latestStatus === 'IN_PROGRESS'
                            ? 'warning'
                            : info.latestStatus === 'PENDING_EVAL'
                              ? 'info'
                              : 'success'
                        }
                      >
                        R{r}: {info.latestStatus === 'IN_PROGRESS' ? 'Live' : `${info.avgPct}%`}
                      </Badge>
                    ))}
                  </div>
                );
              },
            },
            {
              key: 'avg',
              header: 'Overall Avg',
              render: (st) => (
                <span className="font-mono text-xs font-bold">
                  {st.avgScorePct !== null ? `${st.avgScorePct}%` : '—'}
                </span>
              ),
            },
            {
              key: 'flags',
              header: 'Alerts',
              render: (st) => (
                <div className="flex flex-wrap gap-1">
                  {st.pendingEvalCount > 0 && (
                    <Badge tone="info">{st.pendingEvalCount} eval pending</Badge>
                  )}
                  <Badge tone={st.violationsCount > 0 ? 'danger' : 'neutral'}>
                    {st.violationsCount} flags
                  </Badge>
                </div>
              ),
            },
            {
              key: 'last',
              header: 'Last Active',
              render: (st) => (
                <span className="text-xs text-zinc-500">
                  {st.lastActiveAt ? new Date(st.lastActiveAt).toLocaleString() : 'Never'}
                </span>
              ),
            },
            {
              key: 'actions',
              header: 'Inspect',
              render: (st) => (
                <Button size="sm" variant="outline" onClick={() => setSelectedStudent(st)}>
                  <Eye className="h-3.5 w-3.5" />
                  Details
                </Button>
              ),
            },
          ]}
        />
      </div>

      {/* Student Detail Inspection Modal */}
      <Modal
        open={Boolean(selectedStudent)}
        onClose={() => setSelectedStudent(null)}
        title={selectedStudent ? `Student Monitor: ${selectedStudent.name}` : 'Student Details'}
        description={
          selectedStudent
            ? `${selectedStudent.rollNumber ? `${selectedStudent.rollNumber} · ` : ''}${selectedStudent.email}`
            : undefined
        }
        className="max-w-2xl"
      >
        {selectedStudent && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
                <p className="text-[11px] font-semibold uppercase text-zinc-500">Attempts</p>
                <p className="mt-1 text-xl font-bold">{selectedStudent.totalAttempts}</p>
              </div>
              <div className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
                <p className="text-[11px] font-semibold uppercase text-zinc-500">Avg Score</p>
                <p className="mt-1 text-xl font-bold text-blue-600 dark:text-blue-400">
                  {selectedStudent.avgScorePct !== null ? `${selectedStudent.avgScorePct}%` : '—'}
                </p>
              </div>
              <div className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
                <p className="text-[11px] font-semibold uppercase text-zinc-500">Flags</p>
                <p className="mt-1 text-xl font-bold text-rose-600 dark:text-rose-400">
                  {selectedStudent.violationsCount}
                </p>
              </div>
            </div>

            {selectedStudent.skills.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-zinc-500">
                  Declared Skills
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedStudent.skills.map((sk) => (
                    <Badge key={sk} tone="info">
                      {sk}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                Round-by-Round Breakdown
              </p>
              {Object.keys(selectedStudent.roundScores).length === 0 ? (
                <p className="rounded-xl border border-dashed border-zinc-200 p-4 text-center text-xs text-zinc-500 dark:border-zinc-800">
                  This student has not started any rounds yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {Object.entries(selectedStudent.roundScores)
                    .sort(([a], [b]) => Number(a) - Number(b))
                    .map(([rt, info]) => (
                      <div
                        key={rt}
                        className="flex items-center justify-between rounded-xl border border-zinc-200 p-3 text-sm dark:border-zinc-800"
                      >
                        <div>
                          <p className="font-semibold">
                            R{rt}: {ROUND_LABELS[Number(rt) as RoundType] ?? `Round ${rt}`}
                          </p>
                          <p className="text-xs text-zinc-500">
                            {info.attempts} attempt(s) · Latest: {info.latestStatus}
                          </p>
                        </div>
                        <Badge tone={info.latestStatus === 'IN_PROGRESS' ? 'warning' : 'success'}>
                          {info.latestStatus === 'IN_PROGRESS' ? 'Live Now' : `${info.avgPct}%`}
                        </Badge>
                      </div>
                    ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
              <Link href="/faculty/submissions">
                <Button size="sm" variant="secondary">
                  Review / Override Scores
                </Button>
              </Link>
              <Button size="sm" variant="outline" onClick={() => setSelectedStudent(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </PortalShellLayout>
  );
}

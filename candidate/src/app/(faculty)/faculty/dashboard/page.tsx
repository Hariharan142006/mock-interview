'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  CheckSquare,
  ClipboardList,
  FileCheck,
  Sparkles,
  Users,
  Video,
} from 'lucide-react';
import {
  BatchDTO,
  EvaluationStatus,
  EvaluationTaskDTO,
  GDSessionDTO,
  GDSessionStatus,
  TestAssignmentDTO,
} from '@mock/types';
import { Badge, Button, Card, CardSkeleton, MetricTile, MetricTileSkeleton } from '@mock/ui';
import { PortalShellLayout } from '@/components/templates/PortalShellLayout';
import { useAuth } from '@/hooks/useAuth';
import { assignmentService } from '@/services/assignment.service';
import { evaluationService } from '@/services/evaluation.service';
import { facultyBatchService } from '@/services/faculty.service';
import { gdService } from '@/services/gd.service';

export default function FacultyDashboardPage() {
  const { user } = useAuth();
  const [batches, setBatches] = useState<BatchDTO[]>([]);
  const [evalQueue, setEvalQueue] = useState<EvaluationTaskDTO[]>([]);
  const [gdSessions, setGdSessions] = useState<GDSessionDTO[]>([]);
  const [assignments, setAssignments] = useState<TestAssignmentDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.allSettled([
      facultyBatchService.listBatches(),
      evaluationService.listFacultyQueue(),
      gdService.listFacultySessions(),
      assignmentService.listFacultyAssignments(),
    ])
      .then(([bRes, eRes, gRes, aRes]) => {
        if (bRes.status === 'fulfilled') setBatches(bRes.value);
        if (eRes.status === 'fulfilled') setEvalQueue(eRes.value);
        if (gRes.status === 'fulfilled') setGdSessions(gRes.value);
        if (aRes.status === 'fulfilled') setAssignments(aRes.value);
      })
      .finally(() => setLoading(false));
  }, []);

  const pendingEvals = useMemo(
    () => evalQueue.filter((t) => t.status !== EvaluationStatus.COMPLETED),
    [evalQueue]
  );

  const openGdCount = useMemo(
    () => gdSessions.filter((g) => g.status !== GDSessionStatus.COMPLETED).length,
    [gdSessions]
  );

  return (
    <PortalShellLayout
      title="Faculty Mission Control"
      subtitle="Manage student batches, Round 1 evaluations, live GDs, and batch analytics"
    >
      <div className="space-y-6">
        {/* Hero Command Banner */}
        <div className="bg-architect-grid relative overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-950 p-6 text-zinc-100 shadow-xl sm:p-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-amber-500/15 blur-3xl"
          />
          <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-0.5 text-[11px] font-semibold text-amber-400">
                <Sparkles className="h-3 w-3" />
                <span>Faculty Operations Studio</span>
              </div>
              <h2 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                {user?.name ?? 'Faculty Workspace'}
              </h2>
              <p className="max-w-xl text-xs leading-relaxed text-zinc-400 sm:text-sm">
                {pendingEvals.length > 0
                  ? `${pendingEvals.length} Speaking/Writing submissions awaiting rubric grading across ${batches.length} managed batches.`
                  : 'All Round 1 submissions are reviewed. Launch GD sessions or assign new tests below.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link href="/faculty/evaluations">
                <Button size="lg">
                  <CheckSquare className="h-4 w-4" />
                  Open Eval Queue ({pendingEvals.length})
                </Button>
              </Link>
              <Link href="/faculty/gd">
                <Button
                  size="lg"
                  variant="ghost"
                  className="border border-zinc-700 bg-zinc-900/90 text-white hover:border-zinc-500 hover:bg-zinc-800 hover:text-white"
                >
                  Manage GD Rooms
                </Button>
              </Link>
            </div>
          </div>
        </div>

        {/* Live Metric Tiles */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {loading ? (
            <>
              <MetricTileSkeleton />
              <MetricTileSkeleton />
              <MetricTileSkeleton />
              <MetricTileSkeleton />
            </>
          ) : (
            <>
              <MetricTile
                label="Managed Batches"
                value={batches.length}
                hint="Cohorts assigned to you"
                tone="brand"
                icon={<Users className="h-4 w-4" />}
              />
              <MetricTile
                label="Pending R1 Reviews"
                value={pendingEvals.length}
                hint="Speaking & Writing tasks"
                tone="amber"
                icon={<CheckSquare className="h-4 w-4" />}
              />
              <MetricTile
                label="Active GD Rooms"
                value={openGdCount}
                hint={`${gdSessions.length} total sessions`}
                tone="teal"
                icon={<Video className="h-4 w-4" />}
              />
              <MetricTile
                label="Test Assignments"
                value={assignments.length}
                hint="Scheduled mock drives"
                icon={<ClipboardList className="h-4 w-4" />}
              />
            </>
          )}
        </div>

        {/* Live Queues + Batches */}
        {loading ? (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="min-w-0 lg:col-span-6">
              <CardSkeleton lines={5} />
            </div>
            <div className="min-w-0 lg:col-span-6">
              <CardSkeleton lines={5} />
            </div>
          </div>
        ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="space-y-4 lg:col-span-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold tracking-tight">R1 Speaking & Writing Queue</h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Latest submissions awaiting manual rubric scoring
                </p>
              </div>
              <Link
                href="/faculty/evaluations"
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
              >
                Review All
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            {pendingEvals.length === 0 ? (
              <p className="rounded-xl border border-dashed border-zinc-200 p-6 text-center text-xs text-zinc-500 dark:border-zinc-800">
                No pending Communication evaluations right now.
              </p>
            ) : (
              <div className="space-y-2.5">
                {pendingEvals.slice(0, 4).map((task) => (
                  <div
                    key={task.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-zinc-950 dark:text-white">
                        {task.studentName ?? 'Candidate'} · {task.promptTitle}
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        {task.subType} {task.doubleEvaluation ? '· Double Eval' : ''}
                      </p>
                    </div>
                    <Badge tone="warning">{task.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="space-y-4 lg:col-span-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold tracking-tight">Assigned Student Batches</h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Cohorts under your supervision
                </p>
              </div>
              <Link
                href="/faculty/batches"
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
              >
                Manage Batches
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            {batches.length === 0 ? (
              <p className="rounded-xl border border-dashed border-zinc-200 p-6 text-center text-xs text-zinc-500 dark:border-zinc-800">
                No batches assigned yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {batches.slice(0, 4).map((b) => (
                  <Link
                    key={b.id}
                    href={`/faculty/batches/${b.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 transition-colors hover:border-blue-400/60 hover:bg-zinc-100/60 dark:border-zinc-800 dark:bg-zinc-950/60 dark:hover:border-blue-500/50"
                  >
                    <div>
                      <p className="text-sm font-semibold text-zinc-950 dark:text-white">{b.name}</p>
                      <p className="mt-0.5 font-mono text-xs text-zinc-500">
                        {b.academicYear} · {b.studentCount ?? 0} students
                      </p>
                    </div>
                    <Badge tone="info">Monitor Students</Badge>
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>
        )}

        {/* Quick Navigation Grid */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Assign Round / Mock', href: '/faculty/assignments', icon: <ClipboardList className="h-4 w-4 text-blue-500" /> },
            { label: 'Observe Live GD', href: '/faculty/gd', icon: <Video className="h-4 w-4 text-teal-500" /> },
            { label: 'Score Overrides', href: '/faculty/submissions', icon: <FileCheck className="h-4 w-4 text-amber-500" /> },
            { label: 'Batch Analytics & PDF', href: '/faculty/analytics', icon: <BarChart3 className="h-4 w-4 text-emerald-500" /> },
          ].map((nav) => (
            <Link
              key={nav.href}
              href={nav.href}
              className="flex items-center justify-between rounded-2xl border border-zinc-200/90 bg-white p-4 text-sm font-semibold text-zinc-800 shadow-2xs transition-all hover:border-blue-400/60 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/75 dark:text-zinc-200 dark:hover:border-blue-500/50"
            >
              <span className="flex items-center gap-2.5">
                {nav.icon}
                {nav.label}
              </span>
              <ArrowRight className="h-4 w-4 text-zinc-400" />
            </Link>
          ))}
        </div>
      </div>
    </PortalShellLayout>
  );
}

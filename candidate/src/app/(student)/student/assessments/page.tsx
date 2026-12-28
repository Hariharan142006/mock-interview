'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  KeyRound,
  RotateCcw,
  Sparkles,
  Video,
} from 'lucide-react';
import {
  AssignmentMode,
  AttemptStatus,
  GDSessionDTO,
  GDSessionStatus,
  ROUND_LABELS,
  TestAssignmentDTO,
} from '@mock/types';
import {
  Badge,
  Button,
  Card,
  CardSkeleton,
  Input,
  MetricTile,
  SegmentedControl,
  useToast,
} from '@mock/ui';
import { PortalShellLayout } from '@/components/templates/PortalShellLayout';
import { assignmentService } from '@/services/assignment.service';
import { AttemptHistoryItem, attemptService } from '@/services/attempt.service';
import { gdService } from '@/services/gd.service';

type AssessmentFilter = 'all' | 'assigned' | 'in_progress';

function getWindowBadge(startWindow: string, endWindow: string): {
  label: string;
  tone: 'success' | 'info' | 'neutral';
  canEnter: boolean;
} {
  const now = Date.now();
  const start = new Date(startWindow).getTime();
  const end = new Date(endWindow).getTime();
  if (now < start) return { label: 'Upcoming', tone: 'info', canEnter: false };
  if (now > end) return { label: 'Window Closed', tone: 'neutral', canEnter: false };
  return { label: 'Live Now', tone: 'success', canEnter: true };
}

export default function StudentAssessmentsPage() {
  const router = useRouter();
  const { pushToast } = useToast();

  const [assignments, setAssignments] = useState<TestAssignmentDTO[]>([]);
  const [gdSessions, setGdSessions] = useState<GDSessionDTO[]>([]);
  const [history, setHistory] = useState<AttemptHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<AssessmentFilter>('all');
  const [search, setSearch] = useState('');
  const [gdCodeInput, setGdCodeInput] = useState('');
  const [joiningGd, setJoiningGd] = useState(false);

  useEffect(() => {
    Promise.allSettled([
      assignmentService.listStudentAssignments(),
      gdService.listStudentSessions(),
      attemptService.listHistory(),
    ])
      .then(([asgRes, gdRes, histRes]) => {
        if (asgRes.status === 'fulfilled') setAssignments(asgRes.value);
        if (gdRes.status === 'fulfilled') setGdSessions(gdRes.value);
        if (histRes.status === 'fulfilled') setHistory(histRes.value);
      })
      .finally(() => setLoading(false));
  }, []);

  const inProgressAttempts = useMemo(
    () => history.filter((h) => h.status === AttemptStatus.IN_PROGRESS),
    [history]
  );

  const completedAttemptsCount = useMemo(
    () => history.filter((h) => h.status !== AttemptStatus.IN_PROGRESS).length,
    [history]
  );

  const q = search.trim().toLowerCase();

  const filteredAssignments = useMemo(() => {
    if (!q) return assignments;
    return assignments.filter((a) => a.title.toLowerCase().includes(q));
  }, [assignments, q]);

  const filteredGd = useMemo(() => {
    if (!q) return gdSessions;
    return gdSessions.filter(
      (g) => g.title.toLowerCase().includes(q) || g.topicTitle.toLowerCase().includes(q)
    );
  }, [gdSessions, q]);

  const handleJoinGdByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = gdCodeInput.trim().toUpperCase();
    if (!code) return;
    setJoiningGd(true);
    try {
      const session = await gdService.joinByCode(code);
      pushToast(`Joined GD room "${session.title}"`, 'success');
      router.push(`/student/exam/round2/${session.id}`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Invalid GD session code', 'error');
      setJoiningGd(false);
    }
  };

  const showAssigned = filter === 'all' || filter === 'assigned';
  const showInProgress = filter === 'all' || filter === 'in_progress';

  return (
    <PortalShellLayout
      title="Assessments"
      subtitle="View assigned tests, resume active attempts, and join scheduled GD rooms"
    >
      <div className="space-y-6">
        {/* Top Banner: Full Mock Assessment */}
        <div className="bg-architect-grid relative overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-950 p-6 text-zinc-100 shadow-xl sm:p-7">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-blue-600/20 blur-3xl"
          />
          <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-0.5 text-[11px] font-semibold text-blue-400">
                <Sparkles className="h-3 w-3" />
                <span>Assessment Center</span>
              </div>
              <h2 className="text-2xl font-extrabold tracking-tight text-white">
                Placement Assessments &amp; Live Drives
              </h2>
              <p className="max-w-2xl text-xs leading-relaxed text-zinc-400 sm:text-sm">
                Launch your batch&apos;s assigned assessments, resume unfinished exams with
                server-saved answers, or join scheduled Group Discussions.
              </p>
            </div>

            {inProgressAttempts.length > 0 ? (
              <Link
                href={`/student/exam/round${inProgressAttempts[0].roundType}/${inProgressAttempts[0].id}`}
              >
                <Button size="lg">
                  Resume Active Round
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            ) : (
              <Link href="/student/history">
                <Button size="lg" variant="secondary">
                  View Attempt History
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            )}
          </div>
        </div>

        {/* Summary Metrics */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricTile
            label="Assigned Assessments"
            value={loading ? '—' : assignments.length}
            hint="Scheduled for your batch"
            tone="brand"
            icon={<ClipboardCheck className="h-4 w-4" />}
          />
          <MetricTile
            label="In Progress"
            value={loading ? '—' : inProgressAttempts.length}
            hint="Ready to resume"
            tone="amber"
            icon={<RotateCcw className="h-4 w-4" />}
          />
          <MetricTile
            label="Live GD Rooms"
            value={loading ? '—' : gdSessions.length}
            hint="Round 2 scheduled slots"
            tone="teal"
            icon={<Video className="h-4 w-4" />}
          />
          <MetricTile
            label="Completed"
            value={loading ? '—' : completedAttemptsCount}
            hint="Submitted attempts"
            icon={<CheckCircle2 className="h-4 w-4" />}
          />
        </div>

        {/* Filter Bar */}
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'All Assessments' },
              { value: 'assigned', label: 'Assigned & Live', badge: assignments.length + gdSessions.length },
              { value: 'in_progress', label: 'In Progress', badge: inProgressAttempts.length },
            ]}
          />
          <Input
            placeholder="Search assessments, topics, rounds..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full sm:w-72"
          />
        </Card>

        {loading ? (
          <div className="space-y-6" role="status" aria-label="Loading assessments">
            <div className="grid gap-4 md:grid-cols-2">
              <CardSkeleton lines={3} hasFooter />
              <CardSkeleton lines={3} hasFooter />
            </div>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              <CardSkeleton lines={3} hasFooter />
              <CardSkeleton lines={3} hasFooter />
              <CardSkeleton lines={3} hasFooter />
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* In-Progress Attempts */}
            {showInProgress && inProgressAttempts.length > 0 && (
              <Card className="space-y-4 border-amber-300/70 dark:border-amber-800/60">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <RotateCcw className="h-4 w-4 text-amber-500" />
                    <h2 className="text-sm font-bold tracking-tight">
                      Active Attempts Ready to Resume
                    </h2>
                  </div>
                  <Badge tone="warning">{inProgressAttempts.length} Active</Badge>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  {inProgressAttempts.map((att) => (
                    <div
                      key={att.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/40 p-4 dark:border-amber-900/50 dark:bg-amber-950/20"
                    >
                      <div>
                        <p className="text-sm font-bold text-zinc-950 dark:text-white">
                          Round {att.roundType} · {ROUND_LABELS[att.roundType]}
                        </p>
                        <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                          Attempt #{att.attemptNumber} · Started{' '}
                          {new Date(att.startedAt).toLocaleString()}
                        </p>
                      </div>
                      <Link href={`/student/exam/round${att.roundType}/${att.id}`}>
                        <Button size="sm">
                          Resume Now
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {/* Assigned Assessments */}
            {showAssigned && (
              <Card className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CalendarClock className="h-4 w-4 text-blue-500" />
                    <div>
                      <h2 className="text-sm font-bold tracking-tight">
                        Assigned Batch Assessments
                      </h2>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Scheduled tests and full mock drives assigned by your faculty
                      </p>
                    </div>
                  </div>
                  <Badge tone="info">{filteredAssignments.length} Assigned</Badge>
                </div>

                {filteredAssignments.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-zinc-200 p-8 text-center dark:border-zinc-800">
                    <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                      No assigned assessments found for your batch right now.
                    </p>
                    <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                      When your faculty assigns a round or mock drive, it will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {filteredAssignments.map((asg) => {
                      const win = getWindowBadge(asg.startWindow, asg.endWindow);
                      const exhausted = (asg.attemptsUsed ?? 0) >= asg.attemptLimit;
                      const isInProgress = Boolean(asg.activeAttemptId || asg.activeMockSessionId);
                      const roundsLabel =
                        asg.rounds && asg.rounds.length > 0
                          ? asg.rounds.map((r) => `R${r}`).join(' → ')
                          : asg.mode === AssignmentMode.FULL_MOCK
                            ? 'Full Mock Drive'
                            : asg.roundType
                              ? `R${asg.roundType} · ${ROUND_LABELS[asg.roundType]}`
                              : 'Assessment';
                      return (
                        <div
                          key={asg.id}
                          className="flex flex-col justify-between gap-4 rounded-2xl border border-zinc-200/90 bg-zinc-50/70 p-5 dark:border-zinc-800 dark:bg-zinc-950/60"
                        >
                          <div className="space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <Badge tone="info">{roundsLabel}</Badge>
                              <div className="flex items-center gap-1.5">
                                {asg.doubleEvaluation && <Badge tone="neutral">Double Eval</Badge>}
                                <Badge tone={isInProgress ? 'warning' : win.tone}>
                                  {isInProgress ? 'In Progress' : win.label}
                                </Badge>
                              </div>
                            </div>

                            <h3 className="text-base font-bold text-zinc-950 dark:text-white">
                              {asg.title}
                            </h3>

                            {asg.rounds && asg.rounds.length > 1 && (
                              <div className="flex flex-wrap gap-1">
                                {asg.rounds.map((r) => (
                                  <Badge key={r} tone="neutral">
                                    R{r} · {ROUND_LABELS[r]}
                                  </Badge>
                                ))}
                              </div>
                            )}

                            <div className="space-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                              <p>
                                Window: {new Date(asg.startWindow).toLocaleString()} →{' '}
                                {new Date(asg.endWindow).toLocaleString()}
                              </p>
                              <p className="font-mono">
                                Attempts used: {asg.attemptsUsed ?? 0} / {asg.attemptLimit}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center justify-end border-t border-zinc-200/70 pt-3 dark:border-zinc-800">
                            {isInProgress ? (
                              <Link
                                href={
                                  asg.activeMockSessionId
                                    ? `/student/mock/${asg.activeMockSessionId}`
                                    : `/student/exam/precheck/${asg.id}`
                                }
                              >
                                <Button size="sm">
                                  Resume Assessment
                                  <ArrowRight className="h-3.5 w-3.5" />
                                </Button>
                              </Link>
                            ) : exhausted ? (
                              <Badge tone="neutral">Attempt Limit Reached</Badge>
                            ) : !win.canEnter ? (
                              <Badge tone={win.tone}>{win.label}</Badge>
                            ) : (
                              <Link href={`/student/exam/precheck/${asg.id}`}>
                                <Button size="sm">
                                  System Check & Start
                                  <ArrowRight className="h-3.5 w-3.5" />
                                </Button>
                              </Link>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            )}

            {/* Live GD Sessions + Join by Code */}
            {showAssigned && (
              <Card className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Video className="h-4 w-4 text-teal-500" />
                    <div>
                      <h2 className="text-sm font-bold tracking-tight">
                        Live Group Discussion Assessments (Round 2)
                      </h2>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Enter a Session Code from your faculty/admin or open your scheduled rooms
                      </p>
                    </div>
                  </div>
                  <Badge tone="success">{filteredGd.length} Scheduled</Badge>
                </div>

                {/* Join by Session Code Bar */}
                <form
                  onSubmit={handleJoinGdByCode}
                  className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/60"
                >
                  <div className="flex items-center gap-2 pl-1 text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                    <KeyRound className="h-4 w-4 text-teal-500" />
                    <span>Join via Session Code:</span>
                  </div>
                  <Input
                    value={gdCodeInput}
                    onChange={(e) => setGdCodeInput(e.target.value.toUpperCase())}
                    placeholder="e.g. GD-7K4M92"
                    className="w-48 font-mono uppercase"
                  />
                  <Button type="submit" size="sm" variant="secondary" loading={joiningGd}>
                    Join GD Room
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </form>

                {filteredGd.length > 0 && (
                  <div className="grid gap-4 md:grid-cols-2">
                    {filteredGd.map((gd) => (
                      <div
                        key={gd.id}
                        className="flex flex-col justify-between gap-4 rounded-2xl border border-zinc-200/90 bg-zinc-50/70 p-5 dark:border-zinc-800 dark:bg-zinc-950/60"
                      >
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <Badge tone="success">{gd.status}</Badge>
                              <Badge tone="neutral" className="font-mono">
                                {gd.sessionCode}
                              </Badge>
                            </div>
                            <span className="font-mono text-xs text-zinc-500">
                              Prep {Math.round(gd.prepSeconds / 60)}m · Discuss{' '}
                              {Math.round(gd.discussSeconds / 60)}m
                            </span>
                          </div>
                          <h3 className="text-base font-bold text-zinc-950 dark:text-white">
                            {gd.title}
                          </h3>
                          <p className="text-xs text-zinc-600 dark:text-zinc-400">
                            Topic: <span className="font-semibold">{gd.topicTitle}</span>
                          </p>
                        </div>
                        <div className="flex justify-end border-t border-zinc-200/70 pt-3 dark:border-zinc-800">
                          <Link href={`/student/exam/round2/${gd.id}`}>
                            <Button
                              size="sm"
                              variant={gd.status === GDSessionStatus.COMPLETED ? 'outline' : 'secondary'}
                            >
                              {gd.status === GDSessionStatus.COMPLETED
                                ? 'View Scorecard'
                                : 'Join Live Meet Room'}
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            )}
          </div>
        )}
      </div>
    </PortalShellLayout>
  );
}

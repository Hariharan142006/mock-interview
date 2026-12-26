'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Award,
  Bot,
  BrainCircuit,
  Bug,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Headphones,
  History,
  KeyRound,
  Play,
  Sparkles,
  Trophy,
  UserCircle,
  Video,
} from 'lucide-react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import {
  GDSessionDTO,
  ROUND_LABELS,
  RoundType,
  StudentDashboardAnalyticsDTO,
  TestAssignmentDTO,
} from '@mock/types';
import { Badge, Button, Card, DashboardSkeleton, Input, MetricTile, useToast } from '@mock/ui';
import { PortalShellLayout } from '@/components/templates/PortalShellLayout';
import { useAuth } from '@/hooks/useAuth';
import { analyticsService } from '@/services/analytics.service';
import { assignmentService } from '@/services/assignment.service';
import { attemptService } from '@/services/attempt.service';
import { gdService } from '@/services/gd.service';

const ROUND_ICONS: Record<number, React.ReactNode> = {
  1: <Headphones className="h-4 w-4" />,
  2: <Video className="h-4 w-4" />,
  3: <Code2 className="h-4 w-4" />,
  4: <Bug className="h-4 w-4" />,
  5: <Bot className="h-4 w-4" />,
  6: <BrainCircuit className="h-4 w-4" />,
};

const ROUND_MODE_HINT: Record<number, string> = {
  1: 'LSRW · Auto + Faculty',
  2: 'LiveKit · 4–8 Students',
  3: 'MCQ + Docker Sandbox',
  4: 'Bug Patch + Diff',
  5: 'AI Copilot + Audit',
  6: 'Quant · Logical · Verbal',
};

export default function StudentDashboardPage() {
  const { user } = useAuth();
  const router = useRouter();
  const { pushToast } = useToast();

  const [assignments, setAssignments] = useState<TestAssignmentDTO[]>([]);
  const [gdSessions, setGdSessions] = useState<GDSessionDTO[]>([]);
  const [dashStats, setDashStats] = useState<StudentDashboardAnalyticsDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [startingMock, setStartingMock] = useState(false);
  const [gdCodeInput, setGdCodeInput] = useState('');
  const [joiningGd, setJoiningGd] = useState(false);

  useEffect(() => {
    Promise.allSettled([
      assignmentService.listStudentAssignments(),
      gdService.listStudentSessions(),
      analyticsService.getStudentDashboard(),
    ])
      .then(([aRes, gRes, dRes]) => {
        if (aRes.status === 'fulfilled') setAssignments(aRes.value);
        if (gRes.status === 'fulfilled') setGdSessions(gRes.value);
        if (dRes.status === 'fulfilled') setDashStats(dRes.value);
      })
      .finally(() => setLoading(false));
  }, []);

  const handlePracticeRound = async (roundType: RoundType) => {
    try {
      const attempt = await attemptService.start({ roundType });
      router.push(`/student/exam/round${roundType}/${attempt.id}`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to start round', 'error');
    }
  };

  const handleStartFullMock = async () => {
    setStartingMock(true);
    try {
      const session = await attemptService.startMockSession();
      router.push(`/student/mock/${session.id}`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to start Full Mock', 'error');
      setStartingMock(false);
    }
  };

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

  const readiness = dashStats?.readinessScore ?? 0;
  const ringCircumference = 2 * Math.PI * 38;
  const ringOffset = ringCircumference - (Math.min(100, Math.max(0, readiness)) / 100) * ringCircumference;

  return (
    <PortalShellLayout
      title="Student Dashboard"
      subtitle="Track readiness across all 6 placement interview rounds"
    >
      {loading ? (
        <DashboardSkeleton accent="brand" metricCount={4} hasChart hasTable />
      ) : (
      <div className="space-y-6">
        {/* Hero Readiness Banner */}
        <div className="bg-architect-grid relative overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-950 p-6 text-zinc-100 shadow-xl sm:p-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-blue-600/20 blur-3xl"
          />
          <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="flex items-center gap-5">
              {/* Circular SVG Readiness Ring */}
              <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
                <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
                  <circle
                    cx="48"
                    cy="48"
                    r="38"
                    stroke="currentColor"
                    strokeWidth="7"
                    fill="transparent"
                    className="text-zinc-800"
                  />
                  <circle
                    cx="48"
                    cy="48"
                    r="38"
                    stroke="currentColor"
                    strokeWidth="7"
                    strokeLinecap="round"
                    fill="transparent"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    className="text-blue-500 transition-all duration-700"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-lg font-extrabold tracking-tight tabular-nums text-white">
                    {dashStats?.readinessScore !== null && dashStats?.readinessScore !== undefined
                      ? `${dashStats.readinessScore}%`
                      : '--%'}
                  </span>
                  <span className="text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
                    Ready
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-0.5 text-[11px] font-semibold text-blue-400">
                  <Sparkles className="h-3 w-3" />
                  <span>Placement Readiness Command</span>
                </div>
                <h2 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                  Welcome back, {user?.name ?? 'Candidate'}
                </h2>
                <p className="max-w-xl text-xs leading-relaxed text-zinc-400 sm:text-sm">
                  You have completed{' '}
                  <span className="font-semibold text-white">
                    {dashStats?.roundsCompleted ?? 0} of 6
                  </span>{' '}
                  unique placement rounds across{' '}
                  <span className="font-semibold text-white">
                    {dashStats?.totalAttempts ?? 0}
                  </span>{' '}
                  recorded attempts.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button size="lg" loading={startingMock} onClick={handleStartFullMock}>
                <Play className="h-4 w-4" />
                Start Full Mock Interview
              </Button>
              <Link href="/student/assessments">
                <Button
                  size="lg"
                  variant="ghost"
                  className="border border-zinc-700 bg-zinc-900/90 text-white hover:border-zinc-500 hover:bg-zinc-800 hover:text-white"
                >
                  All Assessments
                </Button>
              </Link>
            </div>
          </div>
        </div>

        {/* 4 Metric Tiles */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricTile
            label="Readiness Score"
            value={
              dashStats?.readinessScore !== null && dashStats?.readinessScore !== undefined
                ? `${dashStats.readinessScore}%`
                : '--%'
            }
            hint="Weighted across practiced rounds"
            tone="brand"
            icon={<Award className="h-4 w-4" />}
          />
          <MetricTile
            label="Rounds Covered"
            value={`${dashStats?.roundsCompleted ?? 0} / 6`}
            hint="Unique round categories"
            tone="teal"
            icon={<CheckCircle2 className="h-4 w-4" />}
          />
          <MetricTile
            label="Total Attempts"
            value={dashStats?.totalAttempts ?? 0}
            hint="Practice & assigned submissions"
            icon={<History className="h-4 w-4" />}
          />
          <MetricTile
            label="Assigned Tests"
            value={assignments.length}
            hint={gdSessions.length > 0 ? `+ ${gdSessions.length} GD rooms` : 'Scheduled for your batch'}
            tone="amber"
            icon={<ClipboardCheck className="h-4 w-4" />}
          />
        </div>

        {/* Radar & Profile Spotlight */}
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold tracking-tight text-zinc-950 dark:text-white">
                  6-Round Skill Radar
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Normalized percentage accuracy per interview module
                </p>
              </div>
              <Badge tone="info">Live Analytics</Badge>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={dashStats?.skillRadar ?? []}>
                  <PolarGrid stroke="#71717a" strokeOpacity={0.25} />
                  <PolarAngleAxis dataKey="round" tick={{ fill: '#71717a', fontSize: 11 }} />
                  <PolarRadiusAxis
                    angle={30}
                    domain={[0, 100]}
                    tick={{ fill: '#71717a', fontSize: 10 }}
                  />
                  <Radar
                    name="Score %"
                    dataKey="scorePct"
                    stroke="#2563eb"
                    fill="#3b82f6"
                    fillOpacity={0.3}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#18181b',
                      borderColor: '#27272a',
                      borderRadius: '0.75rem',
                      color: '#fafafa',
                      fontSize: '12px',
                    }}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="flex flex-col justify-between lg:col-span-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold tracking-tight text-zinc-950 dark:text-white">
                  Round Mastery &amp; Skills
                </h2>
                <Link
                  href="/student/profile"
                  className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                >
                  Edit Profile
                </Link>
              </div>

              {/* Per-Round Accuracy Progress Bars */}
              <div className="space-y-2 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  6-Round Breakdown
                </p>
                <div className="space-y-2">
                  {(dashStats?.skillRadar ?? []).map((item) => (
                    <div key={item.round} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-zinc-700 dark:text-zinc-300">
                          {item.round}
                        </span>
                        <span className="font-mono font-bold text-zinc-900 dark:text-white">
                          {item.scorePct}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-blue-600 to-teal-500 transition-all duration-500"
                          style={{ width: `${Math.min(100, Math.max(0, item.scorePct))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                  {(!dashStats?.skillRadar || dashStats.skillRadar.length === 0) && (
                    <p className="text-xs text-zinc-500">
                      Complete a round to unlock your skill breakdown bars.
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Declared Skills
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {user?.skills && user.skills.length > 0 ? (
                    user.skills.map((skill) => (
                      <Badge key={skill} tone="info">
                        {skill}
                      </Badge>
                    ))
                  ) : (
                    <Link
                      href="/student/profile"
                      className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      + Add placement skills in your profile
                    </Link>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Link
                href="/student/assessments"
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-zinc-200/80 p-3 text-xs font-semibold text-zinc-700 transition-colors hover:border-blue-400/60 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800/60"
              >
                <ClipboardCheck className="h-4 w-4 text-blue-600" />
                <span>Assessments</span>
              </Link>
              <Link
                href="/student/history"
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-zinc-200/80 p-3 text-xs font-semibold text-zinc-700 transition-colors hover:border-blue-400/60 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800/60"
              >
                <History className="h-4 w-4 text-blue-500" />
                <span>History</span>
              </Link>
              <Link
                href="/student/leaderboard"
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-zinc-200/80 p-3 text-xs font-semibold text-zinc-700 transition-colors hover:border-amber-400/60 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800/60"
              >
                <Trophy className="h-4 w-4 text-amber-500" />
                <span>Rankings</span>
              </Link>
              <Link
                href="/student/profile"
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-zinc-200/80 p-3 text-xs font-semibold text-zinc-700 transition-colors hover:border-teal-400/60 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800/60"
              >
                <UserCircle className="h-4 w-4 text-teal-500" />
                <span>Profile</span>
              </Link>
            </div>
          </Card>
        </div>

        {/* Upcoming Assigned Tests */}
        {assignments.length > 0 && (
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-blue-500" />
                <h2 className="text-sm font-bold tracking-tight">Upcoming Assigned Tests</h2>
              </div>
              <Badge tone="warning">{assignments.length} Pending</Badge>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {assignments.map((asg) => (
                <div
                  key={asg.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200/90 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60"
                >
                  <div>
                    <p className="text-sm font-bold text-zinc-950 dark:text-white">{asg.title}</p>
                    <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                      {asg.rounds && asg.rounds.length > 1
                        ? asg.rounds.map((r) => `R${r}`).join(' → ')
                        : asg.roundType
                          ? `R${asg.roundType} · ${ROUND_LABELS[asg.roundType]}`
                          : 'Full Mock Drive'}{' '}
                      · Attempts: {asg.attemptsUsed ?? 0}/{asg.attemptLimit}
                    </p>
                  </div>
                  <Link
                    href={
                      asg.activeMockSessionId
                        ? `/student/mock/${asg.activeMockSessionId}`
                        : `/student/exam/precheck/${asg.id}`
                    }
                  >
                    <Button size="sm">
                      {asg.activeAttemptId || asg.activeMockSessionId
                        ? 'Resume Test'
                        : 'System Check & Start'}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* Group Discussions (Round 2) — Join by Code + Scheduled Rooms */}
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Video className="h-4 w-4 text-teal-500" />
              <h2 className="text-sm font-bold tracking-tight">
                Group Discussions (Round 2)
              </h2>
            </div>
            <Badge tone="success">LiveKit · Session Code Join</Badge>
          </div>

          <form
            onSubmit={handleJoinGdByCode}
            className="flex flex-wrap items-center gap-2.5 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/60"
          >
            <span className="inline-flex items-center gap-1.5 pl-1 text-xs font-semibold text-zinc-600 dark:text-zinc-300">
              <KeyRound className="h-4 w-4 text-teal-500" />
              Join with Session Code:
            </span>
            <Input
              value={gdCodeInput}
              onChange={(e) => setGdCodeInput(e.target.value.toUpperCase())}
              placeholder="e.g. GD-7K4M92"
              className="w-44 font-mono uppercase"
            />
            <Button type="submit" size="sm" variant="secondary" loading={joiningGd}>
              Join GD Room
            </Button>
          </form>

          {gdSessions.length > 0 && (
            <div className="grid gap-3 md:grid-cols-2">
              {gdSessions.map((gd) => (
                <div
                  key={gd.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200/90 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-zinc-950 dark:text-white">{gd.title}</p>
                      <Badge tone="neutral" className="font-mono">
                        {gd.sessionCode}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                      Topic: {gd.topicTitle} · Status: {gd.status}
                    </p>
                  </div>
                  <Link href={`/student/exam/round2/${gd.id}`}>
                    <Button size="sm" variant="secondary">
                      Join GD Room
                    </Button>
                  </Link>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* 6-Round Practice Matrix */}
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold tracking-tight text-zinc-950 dark:text-white">
                Practice Individual Rounds
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Launch any self-paced round immediately or view scheduled GD sessions
              </p>
            </div>
          </div>
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {(Object.values(RoundType).filter((v) => typeof v === 'number') as RoundType[]).map(
              (round) => {
                const isSolo = round !== RoundType.GROUP_DISCUSSION;
                return (
                  <div
                    key={round}
                    className="group flex flex-col justify-between gap-4 rounded-2xl border border-zinc-200/80 bg-zinc-50/50 p-4 transition-all hover:border-blue-400/70 hover:bg-white dark:border-zinc-800 dark:bg-zinc-950/50 dark:hover:border-blue-500/50 dark:hover:bg-zinc-900/90"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-200/70 text-zinc-800 transition-colors group-hover:bg-blue-600 group-hover:text-white dark:bg-zinc-800 dark:text-zinc-200">
                          {ROUND_ICONS[round]}
                        </span>
                        <div>
                          <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                            Round {round}
                          </p>
                          <p className="text-sm font-bold text-zinc-950 dark:text-white">
                            {ROUND_LABELS[round]}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-zinc-200/60 pt-3 dark:border-zinc-800/80">
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {ROUND_MODE_HINT[round]}
                      </span>
                      {isSolo ? (
                        <Button size="sm" variant="outline" onClick={() => handlePracticeRound(round)}>
                          Practice
                        </Button>
                      ) : (
                        <Badge tone="info">Live Slot</Badge>
                      )}
                    </div>
                  </div>
                );
              }
            )}
          </div>
        </Card>
      </div>
      )}
    </PortalShellLayout>
  );
}

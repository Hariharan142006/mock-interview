'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Play,
  Sparkles,
} from 'lucide-react';
import { MockSessionDTO, ROUND_LABELS } from '@mock/types';
import { Badge, Button, Card, Modal, Skeleton, useToast } from '@mock/ui';
import { cn } from '@mock/utils';
import { PortalShellLayout } from '@/components/templates/PortalShellLayout';
import { formatTimeLeftHms } from '@/components/organisms/exam/QuestionSummaryDrawer';
import { useServerTimer } from '@/hooks/useServerTimer';
import { attemptService } from '@/services/attempt.service';

export default function FullMockSessionPage() {
  const params = useParams<{ sessionId: string }>();
  const router = useRouter();
  const { pushToast } = useToast();

  const [session, setSession] = useState<MockSessionDTO | null>(null);
  const [advancing, setAdvancing] = useState(false);
  const [skipConfirmOpen, setSkipConfirmOpen] = useState(false);

  const loadSession = () => {
    attemptService
      .getMockSession(params.sessionId)
      .then(setSession)
      .catch((err) => pushToast(err instanceof Error ? err.message : 'Failed to load mock session', 'error'));
  };

  useEffect(() => {
    loadSession();
  }, [params.sessionId]);

  const handleNext = async (skipBreak = false) => {
    if (!session || advancing) return;
    setAdvancing(true);
    try {
      const updated = await attemptService.advanceMockSession(session.id, { skipBreak });
      setSession(updated);
      setSkipConfirmOpen(false);
      const currentSummary = updated.roundSummaries[updated.currentRoundIndex];
      if (updated.status === 'IN_PROGRESS' && currentSummary?.attemptId) {
        router.push(`/student/exam/round${currentSummary.roundType}/${currentSummary.attemptId}`);
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to advance round', 'error');
    } finally {
      setAdvancing(false);
    }
  };

  const { remainingSeconds: breakRemainingSeconds } = useServerTimer(
    session?.status === 'ON_BREAK' ? session.breakEndsAt : undefined
  );

  if (!session) {
    return (
      <PortalShellLayout
        title="Assessment Round Pipeline"
        subtitle="Loading round stages and readiness progress..."
      >
        <div className="space-y-5" role="status" aria-label="Loading mock session pipeline">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-zinc-200/90 bg-white p-5 dark:border-zinc-800/80 dark:bg-zinc-900/75">
            <div className="space-y-2">
              <Skeleton className="h-5 w-40 rounded-full" />
              <Skeleton className="h-6 w-64 rounded-lg" />
            </div>
            <Skeleton className="h-10 w-36 rounded-xl" />
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="space-y-3 rounded-2xl border border-zinc-200/90 bg-white p-5 dark:border-zinc-800/80 dark:bg-zinc-900/75"
              >
                <div className="flex items-center justify-between">
                  <Skeleton className="h-5 w-24 rounded-full" />
                  <Skeleton className="h-5 w-20 rounded-full" />
                </div>
                <Skeleton className="h-5 w-40 rounded-md" />
                <Skeleton className="h-8 w-full rounded-xl" />
              </div>
            ))}
          </div>
        </div>
      </PortalShellLayout>
    );
  }

  const currentRound = session.roundSummaries[session.currentRoundIndex];
  const isBreakActive =
    session.status === 'ON_BREAK' && breakRemainingSeconds > 0;
  const completedCount = session.roundSummaries.filter(
    (r) =>
      r.status === 'EVALUATED' ||
      r.status === 'AUTO_SUBMITTED' ||
      r.status === 'SUBMITTED' ||
      r.status === 'PENDING_EVAL'
  ).length;

  return (
    <PortalShellLayout
      title="Assessment Round Pipeline"
      subtitle="Complete each configured round in sequence for your combined readiness report"
    >
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Top Pipeline Summary Banner */}
        <div className="bg-architect-grid relative overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-950 p-6 text-zinc-100 shadow-xl">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-blue-600/20 blur-3xl"
          />
          <div className="relative flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-0.5 text-[11px] font-semibold text-blue-400">
                <Sparkles className="h-3 w-3" />
                <span>
                  {session.status === 'COMPLETED' ? 'Assessment Complete' : 'Multi-Round Pipeline'}
                </span>
              </div>
              <h2 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                {completedCount} of {session.roundOrder.length} Rounds Completed
              </h2>
              <p className="text-xs text-zinc-400">
                Round sequence: {session.roundOrder.map((r) => `R${r}`).join(' → ')}
              </p>
            </div>

            {session.status === 'COMPLETED' ? (
              <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                    Weighted Score
                  </p>
                  <p className="font-mono text-2xl font-extrabold text-white">
                    {session.finalWeightedScore ?? 0}%
                  </p>
                  {session.isProvisional && session.totalConfiguredWeight ? (
                    <p className="text-[10px] text-amber-300">
                      Provisional ({session.includedWeight ?? 0}/{session.totalConfiguredWeight} weight scored)
                    </p>
                  ) : null}
                </div>
                <Badge tone="success" className="gap-1 px-3 py-1 text-xs">
                  <Award className="h-3.5 w-3.5" />
                  {session.readinessRating}
                </Badge>
              </div>
            ) : currentRound?.status === 'IN_PROGRESS' && currentRound.attemptId ? (
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`/student/exam/round${currentRound.roundType}/${currentRound.attemptId}`}>
                  <Button>
                    <Play className="h-4 w-4" />
                    Resume Round {currentRound.roundType}
                  </Button>
                </Link>
                <Button
                  variant="outline"
                  className="border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 hover:text-white"
                  onClick={() => setSkipConfirmOpen(true)}
                >
                  Skip &amp; Submit Round
                </Button>
              </div>
            ) : (
              <Button loading={advancing} onClick={() => void handleNext(isBreakActive)}>
                <Play className="h-4 w-4" />
                {session.status === 'ON_BREAK'
                  ? isBreakActive
                    ? `Skip Break & Enter R${currentRound?.roundType ?? ''}`
                    : `Start Round ${currentRound?.roundType ?? ''}`
                  : session.currentRoundIndex >= session.roundOrder.length - 1
                    ? 'Finalize Full Mock Report'
                    : 'Start Next Round'}
              </Button>
            )}
          </div>
        </div>

        {session.status === 'ON_BREAK' && (
          <Card className="flex flex-wrap items-center justify-between gap-4 border-amber-300 bg-amber-50/70 dark:border-amber-800/70 dark:bg-amber-950/30">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                Scheduled Break Lobby — Round {currentRound?.roundType}
              </p>
              <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                Your next round timer has <span className="font-bold">not started yet</span>. Enter
                after the countdown or skip the break whenever you are ready.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="rounded-xl border border-amber-300 bg-white px-3.5 py-2 font-mono text-sm font-bold text-amber-800 dark:border-amber-700 dark:bg-zinc-900 dark:text-amber-200">
                {formatTimeLeftHms(breakRemainingSeconds)}
              </span>
              <Button
                size="sm"
                loading={advancing}
                onClick={() => void handleNext(isBreakActive)}
              >
                {isBreakActive ? 'Skip Break & Start' : 'Enter Round'}
              </Button>
            </div>
          </Card>
        )}

        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold tracking-tight text-zinc-950 dark:text-white">
              Round Sequence Progress
            </h2>
            <Badge tone={session.status === 'ON_BREAK' ? 'warning' : 'info'}>
              {session.status}
            </Badge>
          </div>

          <div className="space-y-3">
            {session.roundSummaries.map((r, idx) => {
              const isCurrent = idx === session.currentRoundIndex && session.status !== 'COMPLETED';
              const isDone =
                r.status === 'EVALUATED' ||
                r.status === 'AUTO_SUBMITTED' ||
                r.status === 'SUBMITTED' ||
                r.status === 'PENDING_EVAL';
              return (
                <div
                  key={r.roundType}
                  className={cn(
                    'flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4 transition-all',
                    isCurrent
                      ? 'border-blue-500/70 bg-blue-50/50 dark:border-blue-500/50 dark:bg-blue-950/20'
                      : isDone
                        ? 'border-emerald-200/90 bg-emerald-50/30 dark:border-emerald-900/50 dark:bg-emerald-950/15'
                        : 'border-zinc-200/90 bg-zinc-50/60 dark:border-zinc-800 dark:bg-zinc-950/50'
                  )}
                >
                  <div className="flex items-center gap-3.5">
                    <span
                      className={cn(
                        'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-extrabold',
                        isDone
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : isCurrent
                            ? 'bg-blue-600 text-white shadow-sm'
                            : 'bg-zinc-200/70 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
                      )}
                    >
                      {isDone ? <CheckCircle2 className="h-4 w-4" /> : `R${r.roundType}`}
                    </span>
                    <div>
                      <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                        Step {idx + 1} · Round {r.roundType}
                      </p>
                      <p className="text-sm font-bold text-zinc-950 dark:text-white">
                        {ROUND_LABELS[r.roundType]}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {r.pct !== undefined && (
                      <Badge tone="info" className="font-mono">
                        {r.pct}%
                      </Badge>
                    )}
                    <Badge
                      tone={
                        r.status === 'EVALUATED'
                          ? 'success'
                          : r.status === 'IN_PROGRESS'
                            ? 'warning'
                            : 'neutral'
                      }
                    >
                      {r.status ?? (isCurrent ? 'Ready' : 'Upcoming')}
                    </Badge>
                    {r.attemptId && r.status === 'IN_PROGRESS' && (
                      <Link href={`/student/exam/round${r.roundType}/${r.attemptId}`}>
                        <Button size="sm">
                          Enter Round
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    )}
                    {r.attemptId && isDone && (
                      <Link href={`/student/results/${r.attemptId}`}>
                        <Button size="sm" variant="outline">
                          View Result
                        </Button>
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
            {session.gdScoreSummary && (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-200/90 bg-emerald-50/30 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/15">
                <div className="flex items-center gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 font-mono text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                      Live Room · Round 2
                    </p>
                    <p className="text-sm font-bold text-zinc-950 dark:text-white">
                      Group Discussion ({session.gdScoreSummary.title})
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <Badge tone="info" className="font-mono">
                    {session.gdScoreSummary.pct}%
                  </Badge>
                  <Badge tone="success">EVALUATED</Badge>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200/80 pt-4 dark:border-zinc-800">
            <Link href="/student/assessments">
              <Button variant="outline">
                <ArrowLeft className="h-4 w-4" />
                Back to Rounds
              </Button>
            </Link>
            {session.status !== 'COMPLETED' && (
              currentRound?.status === 'IN_PROGRESS' && currentRound.attemptId ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/student/exam/round${currentRound.roundType}/${currentRound.attemptId}`}>
                    <Button>
                      <Play className="h-4 w-4" />
                      Resume Round {currentRound.roundType}
                    </Button>
                  </Link>
                  <Button variant="outline" onClick={() => setSkipConfirmOpen(true)}>
                    Skip &amp; Submit Round
                  </Button>
                </div>
              ) : (
                <Button loading={advancing} onClick={() => void handleNext(isBreakActive)}>
                  <Clock className="h-4 w-4" />
                  {session.status === 'ON_BREAK'
                    ? isBreakActive
                      ? `Skip Break & Enter R${currentRound?.roundType ?? ''}`
                      : `Start Round ${currentRound?.roundType ?? ''}`
                    : session.currentRoundIndex >= session.roundOrder.length - 1
                      ? 'Finalize Full Mock Report'
                      : 'Start Next Round'}
                </Button>
              )
            )}
          </div>
        </Card>

        <Modal
          open={skipConfirmOpen}
          onClose={() => setSkipConfirmOpen(false)}
          title="Skip & Submit Active Round?"
          description="Skipping an in-progress round permanently submits your current answers before advancing."
        >
          <div className="space-y-4">
            <p className="text-sm text-zinc-600 dark:text-zinc-300">
              Round {currentRound?.roundType} (
              {currentRound ? ROUND_LABELS[currentRound.roundType] : 'Current Round'}) is still{' '}
              <strong>IN_PROGRESS</strong>. Are you sure you want to submit it now and advance to
              the next stage?
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setSkipConfirmOpen(false)}>
                Keep Working
              </Button>
              <Button
                variant="danger"
                loading={advancing}
                onClick={() => void handleNext(isBreakActive)}
              >
                Confirm Submit &amp; Skip
              </Button>
            </div>
          </div>
        </Modal>
      </div>
    </PortalShellLayout>
  );
}

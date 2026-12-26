'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Copy,
  GraduationCap,
  KeyRound,
  Lightbulb,
  Mic,
  RefreshCw,
  Users,
} from 'lucide-react';
import { GDSessionDTO, GDSessionStatus } from '@mock/types';
import {
  Badge,
  Button,
  Card,
  ExamWorkspaceSkeleton,
  MetricTile,
  Modal,
  ThemeToggle,
  useToast,
} from '@mock/ui';
import { cn } from '@mock/utils';
import { formatTimeLeftHms } from '@/components/organisms/exam/QuestionSummaryDrawer';
import { LiveKitRoomGrid } from '@/components/organisms/gd/LiveKitRoomGrid';
import { PeerFeedbackModal } from '@/components/organisms/gd/PeerFeedbackModal';
import { useAuth } from '@/hooks/useAuth';
import { useServerTimer } from '@/hooks/useServerTimer';
import { useSocket } from '@/hooks/useSocket';
import { gdService } from '@/services/gd.service';

const GD_PHASE_ORDER: GDSessionStatus[] = [
  GDSessionStatus.SCHEDULED,
  GDSessionStatus.PREP,
  GDSessionStatus.DISCUSSION,
  GDSessionStatus.PEER_FEEDBACK,
  GDSessionStatus.COMPLETED,
];

const GD_PHASE_LABELS: Record<GDSessionStatus, string> = {
  [GDSessionStatus.SCHEDULED]: 'Lobby',
  [GDSessionStatus.PREP]: 'Prep',
  [GDSessionStatus.DISCUSSION]: 'Discussion',
  [GDSessionStatus.PEER_FEEDBACK]: 'Peer Review',
  [GDSessionStatus.COMPLETED]: 'Completed',
};

export default function StudentRound2GDPage() {
  const params = useParams<{ sessionId: string }>();
  const { user } = useAuth();
  const { pushToast } = useToast();
  const [session, setSession] = useState<GDSessionDTO | null>(null);
  const [peerDone, setPeerDone] = useState(false);
  const [guidelinesOpen, setGuidelinesOpen] = useState(false);

  const loadSession = () => {
    gdService
      .getSession(params.sessionId)
      .then(setSession)
      .catch((err) => pushToast(err instanceof Error ? err.message : 'Failed to load GD', 'error'));
  };

  useEffect(() => {
    loadSession();
  }, [params.sessionId]);

  useSocket(
    { joinEvent: 'gd:join', leaveEvent: 'gd:leave', roomId: params.sessionId },
    {
      'gd:phase-changed': (updated) => setSession(updated as GDSessionDTO),
      'gd:score-updated': (updated) => setSession(updated as GDSessionDTO),
      'gd:telemetry-updated': (metrics) =>
        setSession((prev) =>
          prev ? { ...prev, participantMetrics: metrics as GDSessionDTO['participantMetrics'] } : prev
        ),
    }
  );

  const { remainingSeconds } = useServerTimer(session?.phaseEndsAt);

  if (!session || !user) {
    return (
      <ExamWorkspaceSkeleton
        mode="media"
        label="Connecting to live Round 2 Group Discussion room..."
      />
    );
  }

  const myEval = session.facultyEvaluations.find((e) => e.studentId === user.id);
  const myPeerAvg = session.peerAverages?.[user.id];
  const currentPhaseIdx = GD_PHASE_ORDER.indexOf(session.status);
  const isUrgent = Boolean(session.phaseEndsAt) && remainingSeconds > 0 && remainingSeconds <= 60;

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(session.sessionCode);
      pushToast(`Copied session code ${session.sessionCode}`, 'success');
    } catch {
      pushToast(`Session code: ${session.sessionCode}`, 'info');
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F8FA] text-zinc-900 dark:bg-[#07080d] dark:text-zinc-100 lg:h-screen lg:overflow-hidden">
      {/* Unstop-Style Top Header */}
      <header className="relative z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-zinc-200 bg-white px-4 dark:border-zinc-800 dark:bg-zinc-950 lg:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#003E85] text-white dark:bg-blue-600">
            <GraduationCap className="h-4 w-4" />
          </div>
          <div className="hidden min-w-0 sm:block">
            <span className="text-sm font-extrabold tracking-tight text-[#003E85] dark:text-white">
              PlacePrep
            </span>
            <p className="truncate text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Round 2 · Group Discussion
            </p>
          </div>
        </div>

        {/* Center: Phase Stepper Pills */}
        <div className="hidden items-center gap-1.5 md:flex">
          {GD_PHASE_ORDER.map((phase, idx) => {
            const active = phase === session.status;
            const done = idx < currentPhaseIdx;
            return (
              <div
                key={phase}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all',
                  active
                    ? 'bg-zinc-900 text-white shadow-sm dark:bg-white dark:text-zinc-950'
                    : done
                      ? 'bg-[#00B36B] text-white'
                      : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
                )}
              >
                <span>{idx + 1}. {GD_PHASE_LABELS[phase]}</span>
              </div>
            );
          })}
        </div>

        {/* Right: Guidelines + Phase Timer */}
        <div className="flex shrink-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => setGuidelinesOpen(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 shadow-2xs transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
            <span className="hidden sm:inline">Guidelines</span>
          </button>

          <div className="flex items-center gap-1.5">
            <span className="hidden text-xs font-medium text-zinc-500 dark:text-zinc-400 lg:inline">
              Phase Timer:
            </span>
            <div
              className={cn(
                'rounded-lg border px-3 py-1.5 font-mono text-xs font-bold tabular-nums sm:text-sm',
                isUrgent
                  ? 'animate-pulse border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-300'
                  : 'border-[#CFE2FF] bg-[#EAF3FF] text-[#005EB8] dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-300'
              )}
            >
              {session.phaseEndsAt ? formatTimeLeftHms(remainingSeconds) : GD_PHASE_LABELS[session.status]}
            </div>
          </div>
        </div>
      </header>

      {/* Split Two-Column GD Workspace */}
      <main className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
        {/* LEFT PANE: Topic Prompt, Peer Feedback & Scorecard */}
        <section className="flex min-h-0 flex-col bg-[#F7F8FA] p-6 dark:bg-zinc-950/90 lg:col-span-5 lg:overflow-y-auto lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {user.email}
            </span>
            <button
              type="button"
              onClick={copyCode}
              title="Copy Session Code"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 font-mono text-xs font-bold text-zinc-700 shadow-2xs transition-colors hover:border-blue-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
            >
              <KeyRound className="h-3 w-3 text-[#0073E6]" />
              <span>{session.sessionCode}</span>
              <Copy className="h-3 w-3 opacity-60" />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 pb-3 dark:border-zinc-800/80">
            <h1 className="text-base font-bold text-zinc-950 dark:text-white">
              {session.title}
            </h1>
            <Badge tone={session.status === GDSessionStatus.DISCUSSION ? 'success' : 'info'}>
              {GD_PHASE_LABELS[session.status]}
            </Badge>
          </div>

          <div className="mt-5 space-y-5">
            <div className="space-y-2 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#0073E6] dark:text-blue-400">
                Assigned Discussion Topic
              </p>
              <h2 className="text-base font-bold text-zinc-950 dark:text-white">
                {session.topicTitle}
              </h2>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                {session.topicPrompt}
              </p>
            </div>

            {session.status === GDSessionStatus.COMPLETED && (
              <div className="rounded-xl border border-amber-300/70 bg-amber-50/80 p-4 text-xs font-medium leading-relaxed text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                This GD session is marked <strong>COMPLETED</strong>. Camera and microphone streams are closed. Your evaluation summary appears below once submitted by faculty.
              </div>
            )}

            {session.status === GDSessionStatus.PEER_FEEDBACK &&
              session.peerFeedbackEnabled &&
              !peerDone && (
                <PeerFeedbackModal
                  session={session}
                  currentUserId={user.id}
                  onSubmitted={() => {
                    setPeerDone(true);
                    loadSession();
                  }}
                />
              )}

            {(session.status === GDSessionStatus.COMPLETED || myEval) && (
              <Card className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-zinc-950 dark:text-white">
                    GD Scorecard &amp; Summary
                  </h3>
                  <Badge tone={myEval ? 'success' : 'warning'}>
                    {myEval ? 'Evaluated by Faculty' : 'Awaiting Rubric Score'}
                  </Badge>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <MetricTile
                    label="Faculty Score"
                    value={myEval ? myEval.totalScore : 'Pending'}
                    hint={myEval?.comment ? `"${myEval.comment}"` : 'Rubric evaluation'}
                    tone="brand"
                    icon={<Award className="h-4 w-4" />}
                  />
                  <MetricTile
                    label="Peer Average"
                    value={myPeerAvg ? `${myPeerAvg.avgScore}/5` : 'N/A'}
                    hint={myPeerAvg ? `${myPeerAvg.count} ratings` : 'No ratings yet'}
                    tone="teal"
                    icon={<Users className="h-4 w-4" />}
                  />
                  <MetricTile
                    label="Speaking Time"
                    value={`${
                      session.participantMetrics.find((m) => m.studentId === user.id)
                        ?.speakingTimeSec ?? 0
                    }s`}
                    hint="Active voice duration"
                    icon={<Mic className="h-4 w-4" />}
                  />
                </div>
              </Card>
            )}
          </div>
        </section>

        {/* RIGHT PANE: Real-Time WebRTC Live Room Stage */}
        <section className="flex min-h-0 flex-col border-t border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/50 lg:col-span-7 lg:overflow-y-auto lg:border-l lg:border-t-0">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold text-zinc-900 dark:text-white">
              Live Discussion Room
            </h2>
            <Badge tone="info" className="font-mono text-[11px]">
              {session.participants.length} / {session.maxParticipants} Participants
            </Badge>
          </div>

          {session.status !== GDSessionStatus.COMPLETED ? (
            <LiveKitRoomGrid session={session} isObserver={false} />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-200 bg-zinc-50/70 p-10 text-center dark:border-zinc-800 dark:bg-zinc-950/60">
              <CheckCircle2 className="h-10 w-10 text-[#00B36B]" />
              <p className="mt-3 text-base font-bold text-zinc-900 dark:text-white">
                Discussion Session Completed
              </p>
              <p className="mt-1 max-w-sm text-xs text-zinc-500">
                You may review your speaking telemetry and faculty rubric score on the left, or return to the Assessments portal.
              </p>
            </div>
          )}
        </section>
      </main>

      {/* Unstop-Style Bottom Bar */}
      <footer className="flex h-16 shrink-0 items-center justify-between gap-3 border-t border-zinc-200 bg-white px-4 dark:border-zinc-800 dark:bg-zinc-950 lg:px-6">
        <Link href="/student/assessments">
          <Button
            type="button"
            className="rounded-lg bg-[#E54D1F] px-5 py-2 text-sm font-semibold text-white hover:bg-[#cc4117]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Rounds
          </Button>
        </Link>

        <div className="flex items-center gap-3">
          <span className="hidden text-xs text-zinc-400 md:inline">
            Candidate ID: {user.email}
          </span>
          <Button type="button" size="sm" variant="outline" onClick={loadSession}>
            <RefreshCw className="h-3.5 w-3.5" />
            Sync Room State
          </Button>
        </div>
      </footer>

      <Modal
        open={guidelinesOpen}
        onClose={() => setGuidelinesOpen(false)}
        title="Group Discussion Guidelines"
        className="max-w-lg"
      >
        <div className="space-y-4 text-sm text-zinc-700 dark:text-zinc-300">
          <ul className="list-disc space-y-2 pl-5 text-xs leading-relaxed">
            <li>Keep your camera enabled and unmute only when speaking clearly into your microphone.</li>
            <li>A silent faculty observer grades Content, Communication, Initiative, Leadership, Listening, and Teamwork live.</li>
            <li>Speaking duration is tracked automatically via real-time audio activity detection (non-AI metrics).</li>
            <li>If Peer Feedback is enabled for this session, submit anonymous ratings once faculty switches phase to Peer Review.</li>
          </ul>
          <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
            <ThemeToggle />
            <Button type="button" size="sm" onClick={() => setGuidelinesOpen(false)}>
              Back to Room
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

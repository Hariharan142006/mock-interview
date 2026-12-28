'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Layers,
  Maximize2,
  Mic,
  RefreshCw,
  ShieldCheck,
  Wifi,
  XCircle,
} from 'lucide-react';
import { AssignmentMode, ROUND_LABELS, TestAssignmentDTO } from '@mock/types';
import { Badge, Button, Card, Skeleton, useToast } from '@mock/ui';
import { PortalShellLayout } from '@/components/templates/PortalShellLayout';
import { assignmentService } from '@/services/assignment.service';
import { attemptService } from '@/services/attempt.service';

export default function PrecheckPage() {
  const params = useParams<{ assignmentId: string }>();
  const router = useRouter();
  const { pushToast } = useToast();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [assignment, setAssignment] = useState<TestAssignmentDTO | null>(null);
  const [assignmentLoading, setAssignmentLoading] = useState(true);
  const [networkLatencyMs, setNetworkLatencyMs] = useState<number | null>(null);
  const [micStatus, setMicStatus] = useState<'pending' | 'ok' | 'fail'>('pending');
  const [camStatus, setCamStatus] = useState<'pending' | 'ok' | 'fail'>('pending');
  const [micLevel, setMicLevel] = useState(0);
  const [fullscreenOk, setFullscreenOk] = useState(false);
  const [camBlockedAck, setCamBlockedAck] = useState(false);
  const [starting, setStarting] = useState(false);

  const stopPreview = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const runChecks = useCallback(async () => {
    stopPreview();
    setMicStatus('pending');
    setCamStatus('pending');

    const start = performance.now();
    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';
      await fetch(`${apiBase}/health`);
      setNetworkLatencyMs(Math.round(performance.now() - start));
    } catch {
      setNetworkLatencyMs(null);
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
      streamRef.current = stream;
      setMicStatus(stream.getAudioTracks().length > 0 ? 'ok' : 'fail');
      setCamStatus(stream.getVideoTracks().length > 0 ? 'ok' : 'fail');

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => undefined);
      }
    } catch {
      setMicStatus('fail');
      setCamStatus('fail');
    }

    setFullscreenOk(Boolean(document.documentElement.requestFullscreen));
  }, [stopPreview]);

  useEffect(() => {
    runChecks();
    setAssignmentLoading(true);
    assignmentService
      .getStudentAssignment(params.assignmentId)
      .then(setAssignment)
      .catch(() => undefined)
      .finally(() => setAssignmentLoading(false));
    return () => stopPreview();
  }, [params.assignmentId, runChecks, stopPreview]);

  // Live audio level meter while preview stream is active
  useEffect(() => {
    if (micStatus !== 'ok' || !streamRef.current || typeof window === 'undefined' || !window.AudioContext) {
      setMicLevel(0);
      return;
    }
    const audioTracks = streamRef.current.getAudioTracks();
    if (audioTracks.length === 0) return;

    const ctx = new AudioContext();
    const src = ctx.createMediaStreamSource(new MediaStream(audioTracks));
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    src.connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);

    const id = setInterval(() => {
      if (ctx.state === 'suspended') ctx.resume().catch(() => undefined);
      analyser.getByteTimeDomainData(data);
      let sumSq = 0;
      for (let i = 0; i < data.length; i++) {
        const n = (data[i] - 128) / 128;
        sumSq += n * n;
      }
      const rms = Math.sqrt(sumSq / data.length);
      setMicLevel(Math.min(100, Math.round(rms * 420)));
    }, 120);

    return () => {
      clearInterval(id);
      src.disconnect();
      ctx.close().catch(() => undefined);
    };
  }, [micStatus]);

  const handleStartTest = async () => {
    if (networkLatencyMs === null) {
      pushToast('Backend connectivity check failed. Re-run checks once online.', 'error');
      return;
    }
    const proctoringActive = !assignment?.proctoring || assignment.proctoring.enabled;
    if (proctoringActive && camStatus === 'fail' && !camBlockedAck) {
      pushToast('Grant camera access or acknowledge the proctoring warning before starting.', 'error');
      return;
    }

    setStarting(true);
    stopPreview();
    try {
      const shouldFullscreen =
        !assignment?.proctoring ||
        (assignment.proctoring.enabled && assignment.proctoring.fullscreenRequired);
      if (
        shouldFullscreen &&
        document.documentElement.requestFullscreen &&
        !document.fullscreenElement
      ) {
        await document.documentElement.requestFullscreen().catch(() => undefined);
      }

      const isMulti =
        assignment &&
        (assignment.mode === AssignmentMode.FULL_MOCK ||
          assignment.mode === AssignmentMode.MULTI_ROUND ||
          (assignment.rounds?.length ?? 0) > 1);

      if (isMulti) {
        const session = await attemptService.startMockSession(params.assignmentId);
        router.replace(`/student/mock/${session.id}`);
        return;
      }

      const attempt = await attemptService.start({ assignmentId: params.assignmentId });
      router.replace(`/student/exam/round${attempt.roundType}/${attempt.id}`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to start test', 'error');
      setStarting(false);
    }
  };

  return (
    <PortalShellLayout
      title="Pre-Test System Check"
      subtitle="Verify microphone, webcam, internet connection, and fullscreen mode before starting"
    >
      <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-12">
        {/* Left: Live Camera & Mic Preview */}
        <Card className="space-y-4 overflow-hidden lg:col-span-5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-500">
              <Camera className="h-4 w-4 text-blue-500" />
              Live Camera Preview
            </span>
            <Badge tone={camStatus === 'ok' ? 'success' : camStatus === 'fail' ? 'warning' : 'neutral'}>
              {camStatus === 'ok' ? 'Active' : camStatus === 'fail' ? 'Blocked' : 'Probing'}
            </Badge>
          </div>

          <div className="relative aspect-video overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full -scale-x-100 object-cover"
            />
            {camStatus !== 'ok' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center text-xs text-zinc-400">
                <Camera className="mb-2 h-7 w-7 text-zinc-600" />
                {camStatus === 'fail'
                  ? 'Camera permission not granted'
                  : 'Requesting webcam access...'}
              </div>
            )}
          </div>

          <div className="space-y-1.5 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-zinc-700 dark:text-zinc-300">
                <Mic className="h-3.5 w-3.5 text-emerald-500" />
                Mic Input Level
              </span>
              <span className="font-mono text-[11px] text-zinc-500">
                {micStatus === 'ok' ? 'Speak to test' : 'Unavailable'}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-100"
                style={{ width: `${Math.max(4, micLevel)}%` }}
              />
            </div>
          </div>
        </Card>

        {/* Right: Assessment Info + System Diagnostics */}
        <Card className="flex flex-col justify-between space-y-5 p-6 lg:col-span-7">
          <div className="space-y-4">
            {assignmentLoading ? (
              <div className="space-y-2.5 rounded-2xl border border-zinc-200/80 bg-zinc-50/60 p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
                <div className="flex items-center justify-between">
                  <Skeleton className="h-4 w-48 rounded-md" />
                  <Skeleton className="h-5 w-20 rounded-full" />
                </div>
                <div className="flex gap-2">
                  <Skeleton className="h-5 w-24 rounded-full" />
                  <Skeleton className="h-5 w-24 rounded-full" />
                </div>
              </div>
            ) : assignment && (
              <div className="rounded-2xl border border-blue-200/80 bg-blue-50/50 p-4 dark:border-blue-900/50 dark:bg-blue-950/25">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-zinc-950 dark:text-white">
                    {assignment.title}
                  </p>
                  <Badge tone="info">{assignment.mode}</Badge>
                </div>
                {assignment.rounds && assignment.rounds.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
                    <Layers className="h-3.5 w-3.5 text-blue-500" />
                    <span>Rounds:</span>
                    {assignment.rounds.map((r) => (
                      <Badge key={r} tone="neutral">
                        R{r} · {ROUND_LABELS[r]}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2.5">
              <div className="flex items-center justify-between rounded-xl border border-zinc-200/90 p-3.5 dark:border-zinc-800">
                <div className="flex items-center gap-3">
                  <Wifi className="h-4 w-4 text-blue-600" />
                  <span className="text-sm font-semibold">Backend Connectivity</span>
                </div>
                {networkLatencyMs !== null ? (
                  <Badge tone="success" className="font-mono">
                    {networkLatencyMs} ms
                  </Badge>
                ) : (
                  <Badge tone="danger">Offline</Badge>
                )}
              </div>

              <div className="flex items-center justify-between rounded-xl border border-zinc-200/90 p-3.5 dark:border-zinc-800">
                <div className="flex items-center gap-3">
                  <Mic className="h-4 w-4 text-blue-600" />
                  <span className="text-sm font-semibold">Microphone Access</span>
                </div>
                {micStatus === 'ok' ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                ) : micStatus === 'fail' ? (
                  <XCircle className="h-5 w-5 text-amber-500" />
                ) : (
                  <Badge>Checking...</Badge>
                )}
              </div>

              <div className="flex items-center justify-between rounded-xl border border-zinc-200/90 p-3.5 dark:border-zinc-800">
                <div className="flex items-center gap-3">
                  <Camera className="h-4 w-4 text-blue-600" />
                  <span className="text-sm font-semibold">Webcam Access</span>
                </div>
                {camStatus === 'ok' ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                ) : camStatus === 'fail' ? (
                  <XCircle className="h-5 w-5 text-amber-500" />
                ) : (
                  <Badge>Checking...</Badge>
                )}
              </div>

              <div className="flex items-center justify-between rounded-xl border border-zinc-200/90 p-3.5 dark:border-zinc-800">
                <div className="flex items-center gap-3">
                  <Maximize2 className="h-4 w-4 text-blue-600" />
                  <span className="text-sm font-semibold">Fullscreen Support</span>
                </div>
                <Badge tone={fullscreenOk ? 'success' : 'warning'}>
                  {fullscreenOk ? 'Supported' : 'Limited'}
                </Badge>
              </div>
            </div>

              <div className="flex items-center gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3.5 py-2.5 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950/60">
                <ShieldCheck className="h-4 w-4 shrink-0 text-teal-500" />
                <span>
                  {assignment?.proctoring
                    ? assignment.proctoring.enabled
                      ? `Assessment Proctoring Active: ${assignment.proctoring.fullscreenRequired ? 'Fullscreen Required · ' : ''}${assignment.proctoring.blockCopyPaste ? 'Copy/Paste Blocked · ' : ''}Max ${assignment.proctoring.maxViolations} violations${assignment.proctoring.autoSubmitOnViolation ? ' (Auto-Submit)' : ''}.`
                      : 'Proctoring checks are disabled for this specific assessment.'
                    : 'Global round proctoring rules & server-authoritative timers begin once you start.'}
                </span>
              </div>

              {networkLatencyMs === null && (
                <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200">
                  Backend server appears unreachable. Click <strong>Re-run Checks</strong> before
                  starting the assessment.
                </div>
              )}

              {(!assignment?.proctoring || assignment.proctoring.enabled) &&
                camStatus === 'fail' && (
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                    <input
                      type="checkbox"
                      checked={camBlockedAck}
                      onChange={(e) => setCamBlockedAck(e.target.checked)}
                      className="mt-0.5 h-3.5 w-3.5 rounded accent-amber-600"
                    />
                    <span>
                      Camera permission is denied or unavailable. I understand webcam proctoring
                      status will be flagged unless enabled via Re-run Checks.
                    </span>
                  </label>
                )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200/80 pt-4 dark:border-zinc-800">
            <div className="flex gap-2">
              <Link href="/student/assessments">
                <Button variant="outline">
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </Button>
              </Link>
              <Button variant="outline" onClick={runChecks}>
                <RefreshCw className="h-4 w-4" />
                Re-run Checks
              </Button>
            </div>
            <Button
              loading={starting}
              disabled={
                networkLatencyMs === null ||
                ((!assignment?.proctoring || assignment.proctoring.enabled) &&
                  camStatus === 'fail' &&
                  !camBlockedAck)
              }
              onClick={handleStartTest}
            >
              Enter Fullscreen &amp; Start Test
            </Button>
          </div>
        </Card>
      </div>
    </PortalShellLayout>
  );
}

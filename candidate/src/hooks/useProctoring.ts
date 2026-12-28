'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ProctoringPolicyDTO, ProctoringViolationType } from '@mock/types';
import { useToast } from '@mock/ui';
import { useSocket } from '@/hooks/useSocket';
import { proctoringService } from '@/services/proctoring.service';

export type CameraProctorStatus = 'off' | 'initializing' | 'active' | 'denied' | 'unsupported';

interface BrowserFaceDetector {
  detect(source: HTMLVideoElement | HTMLCanvasElement): Promise<Array<unknown>>;
}

export function useProctoring(params: {
  attemptId?: string;
  policy?: ProctoringPolicyDTO;
  onForceSubmitted?: () => void;
}) {
  const { attemptId, policy, onForceSubmitted } = params;
  const { pushToast } = useToast();

  const proctoringEnabled = Boolean(policy && policy.enabled !== false);
  const fullscreenRequired = Boolean(proctoringEnabled && policy?.fullscreenRequired);
  const blockCopyPaste = Boolean(proctoringEnabled && policy?.blockCopyPaste);
  const snapshotIntervalSec = Math.max(10, policy?.webcamSnapshotIntervalSec || 30);
  const multiFaceDetection = Boolean(proctoringEnabled && policy?.multiFaceDetection);

  const [violationCount, setViolationCount] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(true);
  const [cameraStatus, setCameraStatus] = useState<CameraProctorStatus>('off');

  const wasFullscreenRef = useRef(false);
  const lastFocusViolationAtRef = useRef(0);
  const lastCopyViolationAtRef = useRef(0);
  const onForceSubmittedRef = useRef(onForceSubmitted);
  onForceSubmittedRef.current = onForceSubmitted;

  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStatusRef = useRef<CameraProctorStatus>('off');
  cameraStatusRef.current = cameraStatus;

  const report = useCallback(
    async (
      type: ProctoringViolationType,
      metadata?: Record<string, unknown>,
      snapshotAssetId?: string
    ) => {
      if (!attemptId || !proctoringEnabled) return;
      try {
        const res = await proctoringService.recordEvent(attemptId, {
          type,
          metadata,
          snapshotAssetId,
        });
        setViolationCount(res.violationCount);
        if (type !== 'SNAPSHOT') {
          const labelMap: Record<ProctoringViolationType, string> = {
            TAB_SWITCH: 'Tab switch detected',
            WINDOW_BLUR: 'Window focus lost',
            FULLSCREEN_EXIT: 'Exited fullscreen mode',
            COPY_PASTE: 'Copy / paste action blocked',
            NO_FACE: 'No face detected in camera frame',
            MULTI_FACE: 'Multiple faces detected in camera frame',
            SNAPSHOT: 'Snapshot',
          };
          pushToast(
            `${labelMap[type]} — ${res.violationCount}/${res.maxViolations} violations`,
            'error'
          );
        }
        if (res.autoSubmitted) {
          onForceSubmittedRef.current?.();
        }
      } catch {
        // Non-blocking
      }
    },
    [attemptId, proctoringEnabled, pushToast]
  );

  const reportRef = useRef(report);
  reportRef.current = report;

  const requestFullscreen = useCallback(async () => {
    if (typeof document === 'undefined') return;
    if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
      try {
        await document.documentElement.requestFullscreen();
        wasFullscreenRef.current = true;
        setIsFullscreen(true);
      } catch {
        // Browser may require direct click gesture
      }
    }
  }, []);

  useSocket(
    attemptId
      ? { joinEvent: 'attempt:join', leaveEvent: 'attempt:leave', roomId: attemptId }
      : undefined,
    {
      'attempt:force-submitted': () => {
        pushToast('Attempt auto-submitted due to proctoring violation limit', 'error');
        onForceSubmittedRef.current?.();
      },
    }
  );

  // Sync fullscreen status & listeners when proctoring is enabled for this attempt
  useEffect(() => {
    if (!attemptId || !proctoringEnabled) {
      setIsFullscreen(true);
      return;
    }

    const currentlyFullscreen =
      typeof document !== 'undefined' && Boolean(document.fullscreenElement);
    wasFullscreenRef.current = currentlyFullscreen;
    setIsFullscreen(!fullscreenRequired || currentlyFullscreen);

    const reportFocusViolation = (type: 'TAB_SWITCH' | 'WINDOW_BLUR') => {
      const now = Date.now();
      if (now - lastFocusViolationAtRef.current < 2500) return;
      lastFocusViolationAtRef.current = now;
      void reportRef.current(type);
    };

    const reportCopyViolation = (eventName: string) => {
      const now = Date.now();
      if (now - lastCopyViolationAtRef.current < 1000) return;
      lastCopyViolationAtRef.current = now;
      void reportRef.current('COPY_PASTE', { event: eventName });
    };

    const handleVisibility = () => {
      if (document.hidden) reportFocusViolation('TAB_SWITCH');
    };

    const handleBlur = () => reportFocusViolation('WINDOW_BLUR');

    const handleFullscreen = () => {
      const activeFs = Boolean(document.fullscreenElement);
      setIsFullscreen(!fullscreenRequired || activeFs);
      if (fullscreenRequired && !activeFs && wasFullscreenRef.current) {
        // Prevent simultaneous blur/visibility events from double-counting the same fullscreen exit
        lastFocusViolationAtRef.current = Date.now();
        void reportRef.current('FULLSCREEN_EXIT');
      }
      wasFullscreenRef.current = activeFs;
    };

    const blockClipboard = (e: Event) => {
      if (!blockCopyPaste) return;
      e.preventDefault();
      reportCopyViolation(e.type);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!blockCopyPaste) return;
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && (key === 'c' || key === 'v' || key === 'x')) {
        e.preventDefault();
        reportCopyViolation(`shortcut_${key}`);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('fullscreenchange', handleFullscreen);
    document.addEventListener('copy', blockClipboard);
    document.addEventListener('cut', blockClipboard);
    document.addEventListener('paste', blockClipboard);
    document.addEventListener('contextmenu', blockClipboard);
    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('fullscreenchange', handleFullscreen);
      document.removeEventListener('copy', blockClipboard);
      document.removeEventListener('cut', blockClipboard);
      document.removeEventListener('paste', blockClipboard);
      document.removeEventListener('contextmenu', blockClipboard);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [attemptId, proctoringEnabled, fullscreenRequired, blockCopyPaste]);

  // Acquire webcam stream once per proctored attempt
  useEffect(() => {
    if (!attemptId || !proctoringEnabled) {
      setCameraStatus('off');
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraStatus('unsupported');
      return;
    }

    let cancelled = false;
    setCameraStatus('initializing');

    navigator.mediaDevices
      .getUserMedia({ video: { width: 320, height: 240, facingMode: 'user' }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const vid = document.createElement('video');
        vid.muted = true;
        vid.playsInline = true;
        vid.srcObject = stream;
        void vid.play().catch(() => undefined);
        videoRef.current = vid;
        setCameraStatus('active');
      })
      .catch(() => {
        if (!cancelled) {
          setCameraStatus('denied');
        }
      });

    return () => {
      cancelled = true;
      if (videoRef.current) {
        videoRef.current.srcObject = null;
        videoRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [attemptId, proctoringEnabled]);

  // Stable periodic webcam frame upload + face check interval (does NOT reset on 1s timer ticks)
  useEffect(() => {
    if (!attemptId || !proctoringEnabled) return;

    const captureAndReport = async () => {
      const vid = videoRef.current;
      let snapshotAssetId: string | undefined;
      const meta: Record<string, unknown> = {
        timestamp: new Date().toISOString(),
        cameraStatus: cameraStatusRef.current,
      };

      if (vid && vid.readyState >= 2 && vid.videoWidth > 0 && vid.videoHeight > 0) {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = vid.videoWidth;
          canvas.height = vid.videoHeight;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
            const blob = await new Promise<Blob | null>((resolve) =>
              canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.72)
            );
            if (blob && blob.size > 0) {
              const uploaded = await proctoringService.uploadSnapshot(blob);
              snapshotAssetId = uploaded.id;
              meta.width = canvas.width;
              meta.height = canvas.height;
            }
          }

          if (
            multiFaceDetection &&
            typeof window !== 'undefined' &&
            'FaceDetector' in window
          ) {
            const DetectorCtor = (
              window as unknown as {
                FaceDetector?: new (opts?: { fastMode?: boolean }) => BrowserFaceDetector;
              }
            ).FaceDetector;
            if (DetectorCtor) {
              const detector = new DetectorCtor({ fastMode: true });
              const faces = await detector.detect(vid);
              meta.faceCount = faces.length;
              if (faces.length === 0) {
                void reportRef.current('NO_FACE', { timestamp: meta.timestamp });
              } else if (faces.length > 1) {
                void reportRef.current('MULTI_FACE', {
                  timestamp: meta.timestamp,
                  faceCount: faces.length,
                });
              }
            }
          }
        } catch {
          meta.captureError = true;
        }
      }

      await reportRef.current('SNAPSHOT', meta, snapshotAssetId);
    };

    const timer = setInterval(() => {
      void captureAndReport();
    }, snapshotIntervalSec * 1000);

    return () => clearInterval(timer);
  }, [attemptId, proctoringEnabled, snapshotIntervalSec, multiFaceDetection]);

  return {
    enabled: proctoringEnabled,
    fullscreenRequired,
    blockCopyPaste,
    isFullscreen,
    cameraStatus,
    violationCount,
    maxViolations: policy?.maxViolations ?? 5,
    tabSwitchLimit: policy?.tabSwitchLimit ?? 3,
    autoSubmitOnViolation: Boolean(policy?.autoSubmitOnViolation),
    requestFullscreen,
  };
}

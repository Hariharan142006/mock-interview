'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Clock, Mic, Radio, Square, UploadCloud } from 'lucide-react';
import { SanitizedQuestionDTO } from '@mock/types';
import { Badge, Button, Card, useToast } from '@mock/ui';
import { formatDuration } from '@mock/utils';
import { PromptImagePreview } from '@/components/molecules/PromptImagePreview';
import { useAudioRecorder } from '@/hooks/useAudioRecorder';
import { attemptService } from '@/services/attempt.service';

export const SpeakingRecorder: React.FC<{
  question: SanitizedQuestionDTO;
  savedAudioAssetId?: string;
  onUploaded: (assetId: string) => void;
  renderPart?: 'all' | 'prompt' | 'recorder';
}> = ({ question, savedAudioAssetId, onUploaded, renderPart = 'all' }) => {
  const { pushToast } = useToast();
  const {
    recording,
    elapsedSec,
    audioBlob,
    previewUrl,
    error,
    startRecording,
    stopRecording,
  } = useAudioRecorder();

  const [prepRemaining, setPrepRemaining] = useState(question.prepSeconds ?? 15);
  const [uploading, setUploading] = useState(false);
  const [uploadFailed, setUploadFailed] = useState(false);
  const lastUploadedBlobRef = useRef<Blob | null>(null);
  const onUploadedRef = useRef(onUploaded);
  onUploadedRef.current = onUploaded;

  useEffect(() => {
    setPrepRemaining(question.prepSeconds ?? 15);
  }, [question.id, question.prepSeconds]);

  useEffect(() => {
    if (prepRemaining <= 0 || recording) return;
    const t = setInterval(() => setPrepRemaining((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [prepRemaining, recording]);

  const uploadRecordingBlob = useCallback(
    async (blob: Blob) => {
      setUploading(true);
      setUploadFailed(false);
      try {
        const asset = await attemptService.uploadSpeakingAudio(blob);
        lastUploadedBlobRef.current = blob;
        onUploadedRef.current(asset.id);
        pushToast('Speaking recording saved to faculty evaluation queue', 'success');
      } catch (err) {
        setUploadFailed(true);
        pushToast(err instanceof Error ? err.message : 'Upload failed — click Retry Upload', 'error');
      } finally {
        setUploading(false);
      }
    },
    [pushToast]
  );

  // Automatically upload each newly stopped recording so audio is never lost if timer expires
  useEffect(() => {
    if (!audioBlob || recording || audioBlob === lastUploadedBlobRef.current) return;
    void uploadRecordingBlob(audioBlob);
  }, [audioBlob, recording, uploadRecordingBlob]);

  const handleUpload = () => {
    if (!audioBlob) return;
    void uploadRecordingBlob(audioBlob);
  };

  const promptCard = (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge tone={prepRemaining > 0 ? 'warning' : 'success'} className="gap-1.5 font-mono">
          <Clock className="h-3.5 w-3.5" />
          {prepRemaining > 0 ? `Prep Time: ${prepRemaining}s` : 'Mic Booth Ready'}
        </Badge>
        {savedAudioAssetId && (
          <Badge tone="success" className="gap-1">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Queued for Faculty
          </Badge>
        )}
      </div>

      <PromptImagePreview assetId={question.imageAssetId} alt={question.title} />

      <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 text-xs leading-relaxed text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400">
        Speak clearly into your microphone. Your recording is automatically saved to the faculty
        evaluation queue as soon as you stop recording.
      </div>
    </Card>
  );

  const recorderCard = (
    <div className="relative overflow-hidden rounded-2xl border border-zinc-800 bg-gradient-to-br from-zinc-950 via-zinc-900 to-zinc-950 p-6 text-zinc-100 shadow-lg">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-rose-500/15 blur-3xl"
        />
        <div className="relative flex h-full flex-col justify-between gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
                  recording
                    ? 'animate-pulse bg-rose-600 text-white shadow-lg shadow-rose-600/30'
                    : 'bg-zinc-800 text-blue-400'
                }`}
              >
                {recording ? <Radio className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </div>
              <div>
                <p className="text-sm font-bold text-white">Voice Capture Booth</p>
                <p className="text-xs text-zinc-400">
                  {recording
                    ? 'Recording live microphone input...'
                    : previewUrl
                      ? 'Audio captured — preview below before saving'
                      : 'Click Start Recording whenever ready'}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 font-mono text-sm font-bold tabular-nums text-white">
              {recording ? (
                <span className="inline-flex items-center gap-2 text-rose-400">
                  <span className="h-2 w-2 animate-ping rounded-full bg-rose-500" />
                  REC {formatDuration(elapsedSec)}
                </span>
              ) : (
                <span>{formatDuration(elapsedSec)}</span>
              )}
            </div>
          </div>

          {error && (
            <p className="rounded-xl border border-rose-500/40 bg-rose-950/70 p-3 text-xs text-rose-200">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            {!recording ? (
              <Button type="button" onClick={startRecording}>
                <Mic className="h-4 w-4" />
                {previewUrl ? 'Re-record Response' : 'Start Recording'}
              </Button>
            ) : (
              <Button type="button" variant="danger" onClick={stopRecording}>
                <Square className="h-4 w-4" />
                Stop Recording ({formatDuration(elapsedSec)})
              </Button>
            )}

            {audioBlob && !recording && (uploading || uploadFailed || !savedAudioAssetId) && (
              <Button
                type="button"
                variant="secondary"
                loading={uploading}
                onClick={handleUpload}
              >
                <UploadCloud className="h-4 w-4" />
                {uploading ? 'Saving Recording...' : uploadFailed ? 'Retry Upload' : 'Save Recording to Queue'}
              </Button>
            )}
          </div>

          {previewUrl && (
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-3.5">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Recording Playback Preview
              </p>
              <audio controls src={previewUrl} className="w-full" />
            </div>
          )}
        </div>
      </div>
  );

  if (renderPart === 'prompt') return promptCard;
  if (renderPart === 'recorder') return recorderCard;

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <div className="lg:col-span-5">{promptCard}</div>
      <div className="lg:col-span-7">{recorderCard}</div>
    </div>
  );
};

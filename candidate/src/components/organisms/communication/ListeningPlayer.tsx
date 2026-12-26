'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Headphones, Pause, Play } from 'lucide-react';
import { SanitizedQuestionDTO } from '@mock/types';
import { Badge, Button, Card, Input, useToast } from '@mock/ui';
import { cn, formatDuration } from '@mock/utils';
import { attemptService } from '@/services/attempt.service';

export const ListeningPlayer: React.FC<{
  attemptId: string;
  question: SanitizedQuestionDTO;
  initialPlayCount?: number;
  subAnswers: Record<string, string>;
  onSubAnswerChange: (subId: string, value: string) => void;
  onPlayCountChange?: (playCount: number) => void;
  renderPart?: 'all' | 'audio' | 'questions';
}> = ({
  attemptId,
  question,
  initialPlayCount = 0,
  subAnswers,
  onSubAnswerChange,
  onPlayCountChange,
  renderPart = 'all',
}) => {
  const { pushToast } = useToast();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playCount, setPlayCount] = useState(initialPlayCount);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [audioLoadError, setAudioLoadError] = useState(false);
  const [startingPlay, setStartingPlay] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [hasActivePlayback, setHasActivePlayback] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const maxPlays = question.maxPlays ?? 2;

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlayCount(initialPlayCount);
    setPlaying(false);
    setPaused(false);
    setHasActivePlayback(false);
    setCurrentTime(0);
    setDuration(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question.id]);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    if (!question.audioAssetId) {
      setAudioUrl(null);
      setAudioLoadError(true);
      setLoadingAudio(false);
      return;
    }
    setLoadingAudio(true);
    setAudioLoadError(false);
    attemptService
      .fetchAuthenticatedMediaUrl(question.audioAssetId)
      .then((url) => {
        objectUrl = url;
        if (active) {
          setAudioUrl(url);
          setAudioLoadError(false);
        } else {
          URL.revokeObjectURL(url);
        }
      })
      .catch(() => {
        if (active) {
          setAudioUrl(null);
          setAudioLoadError(true);
        }
      })
      .finally(() => {
        if (active) setLoadingAudio(false);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(urlRefCleanup(objectUrl));
    };
  }, [question.audioAssetId]);

  function urlRefCleanup(url: string): string {
    return url;
  }

  const handlePlay = async () => {
    if (!question.audioAssetId || audioLoadError || !audioUrl || !audioRef.current) {
      pushToast('Audio clip is missing or failed to load. No play was consumed.', 'error');
      return;
    }

    if (paused && hasActivePlayback) {
      try {
        await audioRef.current.play();
        setPlaying(true);
        setPaused(false);
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'Unable to resume audio', 'error');
      }
      return;
    }

    if (startingPlay || playCount >= maxPlays) {
      if (playCount >= maxPlays) pushToast(`Play limit (${maxPlays}) reached`, 'error');
      return;
    }
    setStartingPlay(true);
    try {
      // Verify playback actually starts in the browser before consuming a play quota
      audioRef.current.currentTime = 0;
      await audioRef.current.play();
      try {
        const res = await attemptService.recordAudioPlay(attemptId, question.id);
        setPlayCount(res.playCount);
        onPlayCountChange?.(res.playCount);
        setHasActivePlayback(true);
        setPlaying(true);
        setPaused(false);
      } catch (limitErr) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
        throw limitErr;
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to play audio', 'error');
    } finally {
      setStartingPlay(false);
    }
  };

  const handlePause = () => {
    if (!audioRef.current || !playing) return;
    audioRef.current.pause();
    setPlaying(false);
    setPaused(true);
  };

  const progressPct =
    duration > 0 ? Math.min(100, Math.round((currentTime / duration) * 100)) : 0;

  return (
    <div className="space-y-5">
      {/* Studio Audio Console Card */}
      {renderPart !== 'questions' && (
      <div className="relative overflow-hidden rounded-2xl border border-zinc-800 bg-gradient-to-br from-zinc-950 via-zinc-900 to-zinc-950 p-5 text-zinc-100 shadow-lg">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-blue-600/20 blur-3xl"
        />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-teal-500 text-white shadow-md shadow-blue-600/30">
              <Headphones className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <p className="text-sm font-bold text-white">Listening Audio Clip</p>
                {playing && (
                  <span className="inline-flex items-end gap-0.5 pt-0.5">
                    <span className="h-2.5 w-0.5 animate-pulse rounded-full bg-emerald-400" />
                    <span className="h-3.5 w-0.5 animate-pulse rounded-full bg-emerald-400" />
                    <span className="h-2 w-0.5 animate-pulse rounded-full bg-emerald-400" />
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-zinc-400">
                Plays used: <span className="font-mono font-semibold text-zinc-200">{playCount} / {maxPlays}</span>
                {paused && hasActivePlayback ? ' · Paused (resume free without using another play)' : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Badge tone={playCount >= maxPlays ? 'danger' : 'info'} className="font-mono">
              {Math.max(0, maxPlays - playCount)} plays left
            </Badge>
            <Button
              type="button"
              size="sm"
              loading={loadingAudio || startingPlay}
              disabled={
                playing ||
                audioLoadError ||
                !audioUrl ||
                (!paused && playCount >= maxPlays)
              }
              onClick={handlePlay}
            >
              <Play className="h-3.5 w-3.5" />
              {paused && hasActivePlayback ? 'Resume' : playing ? 'Playing...' : 'Play Clip'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={!playing}
              onClick={handlePause}
              className="border border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 hover:text-white disabled:opacity-40"
            >
              <Pause className="h-3.5 w-3.5" />
              Pause
            </Button>
          </div>
        </div>

        {audioLoadError && !loadingAudio && (
          <p className="relative mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            Audio clip is unavailable or failed to load. No play allowance was used.
          </p>
        )}

        {audioUrl && (
          <div className="relative mt-4 space-y-1.5 border-t border-zinc-800/90 pt-3.5">
            <div className="flex items-center justify-between font-mono text-[11px] text-zinc-400">
              <span>{playing ? 'Streaming audio...' : paused ? 'Paused' : 'Ready to play'}</span>
              <span>
                {formatDuration(Math.floor(currentTime))} / {formatDuration(Math.floor(duration))}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-500 to-teal-400 transition-all duration-150"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <audio
              ref={audioRef}
              src={audioUrl}
              preload="metadata"
              onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
              onEnded={() => {
                setPlaying(false);
                setPaused(false);
                setHasActivePlayback(false);
                setCurrentTime(0);
              }}
              className="hidden"
            />
          </div>
        )}
      </div>
      )}

      {/* Comprehension Questions */}
      {renderPart !== 'audio' && (
      <div className="grid gap-4">
        {(question.subQuestions ?? []).map((sq, idx) => (
          <Card key={sq.id} className="space-y-3 p-5">
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm font-semibold leading-relaxed text-zinc-900 dark:text-white">
                <span className="mr-1.5 font-mono text-blue-600 dark:text-blue-400">
                  {idx + 1}.
                </span>
                {sq.prompt}
              </p>
              <Badge tone="neutral" className="shrink-0 font-mono text-[11px]">
                {sq.marks} marks
              </Badge>
            </div>

            {sq.questionKind === 'FILL_BLANK' ? (
              <Input
                placeholder="Type your exact answer..."
                value={subAnswers[sq.id] ?? ''}
                onChange={(e) => onSubAnswerChange(sq.id, e.target.value)}
              />
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {(sq.options ?? (sq.questionKind === 'TRUE_FALSE' ? ['True', 'False'] : [])).map(
                  (opt, oIdx) => {
                    const checked = (subAnswers[sq.id] ?? '') === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => onSubAnswerChange(sq.id, opt)}
                        className={cn(
                          'flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-all',
                          checked
                            ? 'border-emerald-500 bg-emerald-50/90 text-emerald-950 shadow-2xs dark:border-emerald-500 dark:bg-emerald-950/50 dark:text-emerald-100'
                            : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900'
                        )}
                      >
                        <span
                          className={cn(
                            'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold',
                            checked
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-zinc-300 text-zinc-500 dark:border-zinc-700'
                          )}
                        >
                          {String.fromCharCode(65 + oIdx)}
                        </span>
                        <span>{opt}</span>
                      </button>
                    );
                  }
                )}
              </div>
            )}
          </Card>
        ))}
      </div>
      )}
    </div>
  );
};

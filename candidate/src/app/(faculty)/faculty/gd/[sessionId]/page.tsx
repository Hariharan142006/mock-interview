'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { Lock, RefreshCw, Trash2 } from 'lucide-react';
import { GDSessionDTO, GDSessionStatus, RubricDTO } from '@mock/types';
import { Badge, Button, Card, CardSkeleton, Input, Select, Skeleton, useToast } from '@mock/ui';
import { LiveKitRoomGrid } from '@/components/organisms/gd/LiveKitRoomGrid';
import { PortalShellLayout } from '@/components/templates/PortalShellLayout';
import { useAuth } from '@/hooks/useAuth';
import { useServerTimer } from '@/hooks/useServerTimer';
import { useSocket } from '@/hooks/useSocket';
import { formatDuration } from '@mock/utils';
import { gdService } from '@/services/gd.service';

export default function FacultyGDObserverRoomPage() {
  const params = useParams<{ sessionId: string }>();
  const { user } = useAuth();
  const { pushToast } = useToast();

  const [session, setSession] = useState<GDSessionDTO | null>(null);
  const [gdRubric, setGdRubric] = useState<RubricDTO | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [scores, setScores] = useState<Record<string, number>>({});
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);

  // Live connected student IDs from LiveKit/WebRTC
  const [onlineStudentIds, setOnlineStudentIds] = useState<string[]>([]);

  // Private Observer Notes state
  const [noteTargetStudentId, setNoteTargetStudentId] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const populateStudentEvaluation = useCallback(
    (sess: GDSessionDTO, studentId: string, rubric: RubricDTO | null) => {
      const myEval = sess.facultyEvaluations.find(
        (e) => e.studentId === studentId && (!user || e.evaluatorId === user.id)
      ) ?? sess.facultyEvaluations.find((e) => e.studentId === studentId);

      if (myEval) {
        setScores(myEval.scoresByCriterion);
        setComment(myEval.comment ?? '');
      } else if (rubric) {
        setScores(Object.fromEntries(rubric.criteria.map((c) => [c.key, 3])));
        setComment('');
      } else {
        setScores({});
        setComment('');
      }
    },
    [user]
  );

  const loadSession = useCallback(async () => {
    try {
      const [sess, rubrics] = await Promise.all([
        gdService.getSession(params.sessionId),
        gdService.listRubrics(),
      ]);
      setSession(sess);
      const r = rubrics.find((item) => item.subType === 'GD') ?? null;
      setGdRubric(r);
      const initialStudentId = selectedStudentId || sess.participants[0]?.id || '';
      if (initialStudentId) {
        setSelectedStudentId(initialStudentId);
        populateStudentEvaluation(sess, initialStudentId, r);
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load GD room', 'error');
    }
  }, [params.sessionId, pushToast, selectedStudentId, populateStudentEvaluation]);

  useEffect(() => {
    loadSession();
  }, [params.sessionId]);

  useSocket(
    { joinEvent: 'gd:join', leaveEvent: 'gd:leave', roomId: params.sessionId },
    {
      'gd:phase-changed': (updated) =>
        setSession((prev) => ({
          ...(updated as GDSessionDTO),
          privateNotes: prev?.privateNotes,
        })),
      'gd:score-updated': (updated) =>
        setSession((prev) => ({
          ...(updated as GDSessionDTO),
          privateNotes: prev?.privateNotes,
        })),
      'gd:telemetry-updated': (metrics) =>
        setSession((prev) =>
          prev ? { ...prev, participantMetrics: metrics as GDSessionDTO['participantMetrics'] } : prev
        ),
    }
  );

  const handleSelectStudent = (studentId: string) => {
    setSelectedStudentId(studentId);
    if (session) {
      populateStudentEvaluation(session, studentId, gdRubric);
    }
  };

  const handlePhase = async (next: GDSessionStatus) => {
    if (!session) return;
    try {
      const updated = await gdService.advancePhase(session.id, next);
      setSession((prev) => ({ ...updated, privateNotes: prev?.privateNotes }));
      pushToast(`Room phase moved to ${updated.status}`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to update phase', 'error');
    }
  };

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !selectedStudentId) return;
    setSaving(true);
    try {
      const updated = await gdService.evaluateParticipant(session.id, {
        studentId: selectedStudentId,
        scoresByCriterion: scores,
        comment: comment.trim() || undefined,
      });
      setSession(updated);
      pushToast('Individual participant marks saved', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save marks', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddPrivateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !noteContent.trim()) return;
    setSavingNote(true);
    try {
      const updated = await gdService.addPrivateNote(session.id, {
        studentId: noteTargetStudentId || undefined,
        content: noteContent.trim(),
      });
      setSession(updated);
      setNoteContent('');
      pushToast('Private note saved (visible to Faculty & Super Admin only)', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save private note', 'error');
    } finally {
      setSavingNote(false);
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    if (!session) return;
    try {
      const updated = await gdService.deletePrivateNote(session.id, noteId);
      setSession(updated);
      pushToast('Private note removed', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to delete private note', 'error');
    }
  };

  const currentTotalScore = useMemo(
    () => Object.values(scores).reduce((sum, v) => sum + (Number(v) || 0), 0),
    [scores]
  );
  const maxTotalScore = useMemo(
    () => gdRubric?.criteria.reduce((sum, c) => sum + c.maxMarks, 0) ?? 30,
    [gdRubric]
  );

  const { remainingSeconds } = useServerTimer(session?.phaseEndsAt);

  if (!session) {
    return (
      <PortalShellLayout
        title="GD Observer Room"
        subtitle="Initializing silent faculty observer controls and WebRTC telemetry..."
      >
        <div className="space-y-6" role="status" aria-label="Loading GD observer room">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-zinc-200/90 bg-white p-5 dark:border-zinc-800/80 dark:bg-zinc-900/75">
            <div className="space-y-2">
              <Skeleton className="h-5 w-36 rounded-full" />
              <Skeleton className="h-6 w-72 rounded-lg" />
            </div>
            <div className="flex gap-2">
              <Skeleton className="h-9 w-24 rounded-xl" />
              <Skeleton className="h-9 w-28 rounded-xl" />
            </div>
          </div>
          <Skeleton className="h-[380px] w-full rounded-2xl" />
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <CardSkeleton lines={6} hasFooter />
            </div>
            <div className="lg:col-span-5">
              <CardSkeleton lines={5} />
            </div>
          </div>
        </div>
      </PortalShellLayout>
    );
  }

  return (
    <PortalShellLayout
      title={`GD Observer: ${session.title}`}
      subtitle={`Topic: ${session.topicTitle}`}
    >
      <div className="space-y-6">
        <Card className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="info">{session.status}</Badge>
              <Badge tone="neutral" className="font-mono">
                Code: {session.sessionCode}
              </Badge>
              <Badge tone="neutral" className="font-mono">
                Capacity: {session.participants.length} / {session.maxParticipants ?? 8}
              </Badge>
              {session.phaseEndsAt && (
                <Badge tone="warning" className="font-mono">
                  Phase Timer: {formatDuration(remainingSeconds)}
                </Badge>
              )}
              <span className="text-sm font-medium">{session.topicTitle}</span>
            </div>
            <p className="mt-1 text-xs text-slate-500">{session.topicPrompt}</p>
            {session.status === GDSessionStatus.COMPLETED && (
              <p className="mt-2 inline-block rounded-lg border border-amber-300/70 bg-amber-50/70 px-2.5 py-1 text-xs font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                Session is COMPLETED — live student cameras &amp; mics are off. Click Reopen Lobby or Start Discussion to resume live video/audio.
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="ghost" onClick={loadSession}>
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
            {session.status === GDSessionStatus.COMPLETED ? (
              <Button size="sm" variant="outline" onClick={() => handlePhase(GDSessionStatus.SCHEDULED)}>
                Reopen Lobby
              </Button>
            ) : null}
            <Button size="sm" variant="outline" onClick={() => handlePhase(GDSessionStatus.PREP)}>
              Start Prep ({session.prepSeconds}s)
            </Button>
            <Button size="sm" onClick={() => handlePhase(GDSessionStatus.DISCUSSION)}>
              Start Discussion ({session.discussSeconds}s)
            </Button>
            {session.peerFeedbackEnabled && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => handlePhase(GDSessionStatus.PEER_FEEDBACK)}
              >
                Open Peer Feedback
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              onClick={() => handlePhase(GDSessionStatus.COMPLETED)}
            >
              Complete GD
            </Button>
          </div>
        </Card>

        <LiveKitRoomGrid
          session={session}
          isObserver={true}
          onOnlineParticipantsChange={setOnlineStudentIds}
        />

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Individual Live Marking */}
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold">Live Individual Marking</h2>
              {selectedStudentId && (
                <Badge tone="info" className="font-mono">
                  Total: {currentTotalScore} / {maxTotalScore}
                </Badge>
              )}
            </div>

            {session.participants.length === 0 ? (
              <p className="rounded-xl border border-dashed border-zinc-200 p-6 text-center text-xs text-zinc-500 dark:border-zinc-800">
                No students have joined or been assigned yet.
              </p>
            ) : (
              <form onSubmit={handleEvaluate} className="space-y-3">
                <Select
                  value={selectedStudentId}
                  onChange={(e) => handleSelectStudent(e.target.value)}
                >
                  {session.participants.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.email})
                    </option>
                  ))}
                </Select>

                {gdRubric?.criteria.map((c) => (
                  <div
                    key={c.key}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-2.5 text-sm dark:border-slate-800"
                  >
                    <span className="min-w-0 flex-1 truncate">{c.label}</span>
                    <div className="flex w-full items-center gap-2 sm:w-auto">
                      <input
                        type="range"
                        aria-label={`${c.label} score slider`}
                        min={0}
                        max={c.maxMarks}
                        step={0.5}
                        value={scores[c.key] ?? 0}
                        onChange={(e) =>
                          setScores((prev) => ({ ...prev, [c.key]: Number(e.target.value) }))
                        }
                        className="min-w-0 flex-1 sm:w-28"
                      />
                      <Input
                        type="number"
                        aria-label={`${c.label} score value`}
                        min={0}
                        max={c.maxMarks}
                        step={0.5}
                        value={String(scores[c.key] ?? 0)}
                        onChange={(e) => {
                          const clamped = Math.min(c.maxMarks, Math.max(0, Number(e.target.value) || 0));
                          setScores((prev) => ({ ...prev, [c.key]: clamped }));
                        }}
                        className="w-16 shrink-0 py-1 text-right font-mono text-xs"
                      />
                      <span className="shrink-0 text-xs text-slate-600 dark:text-slate-400">/{c.maxMarks}</span>
                    </div>
                  </div>
                ))}

                <textarea
                  rows={2}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Student feedback comment (shown on student scorecard)..."
                  className="w-full rounded-xl border border-slate-300 bg-white p-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />

                <Button type="submit" loading={saving}>
                  Save Student Marks ({currentTotalScore}/{maxTotalScore})
                </Button>
              </form>
            )}
          </Card>

          {/* Participants & Click-to-Score Summary */}
          <Card className="space-y-3">
            <h2 className="text-base font-semibold">
              Participants & Individual Scores ({session.participants.length} /{' '}
              {session.maxParticipants ?? 8})
            </h2>
            {session.participants.length === 0 ? (
              <p className="text-xs text-slate-500">Waiting for participants...</p>
            ) : (
              session.participants.map((p) => {
                const evalRow = session.facultyEvaluations.find((e) => e.studentId === p.id);
                const peerAvg = session.peerAverages?.[p.id];
                const metric = session.participantMetrics.find((m) => m.studentId === p.id);
                const isSelected = selectedStudentId === p.id;
                const isOnline = onlineStudentIds.includes(p.id);
                return (
                  <div
                    key={p.id}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm transition-colors ${
                      isSelected
                        ? 'border-blue-500 bg-blue-50/60 dark:border-blue-500/70 dark:bg-blue-950/25'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium">{p.name}</p>
                        <Badge tone={isOnline ? 'success' : 'neutral'}>
                          {isOnline ? 'In Call' : 'Not Joined'}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-500">
                        Speaking: {metric?.speakingTimeSec ?? 0}s
                        {peerAvg ? ` • Peer Avg: ${peerAvg.avgScore}/5 (${peerAvg.count})` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={evalRow ? 'success' : 'neutral'}>
                        {evalRow ? `${evalRow.totalScore} / ${maxTotalScore}` : 'Not Scored'}
                      </Badge>
                      <Button
                        type="button"
                        size="sm"
                        variant={isSelected ? 'secondary' : 'outline'}
                        onClick={() => handleSelectStudent(p.id)}
                      >
                        {isSelected ? 'Scoring' : 'Give Marks'}
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </Card>
        </div>

        {/* Private Notes (Faculty -> Super Admin Only) */}
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold">
                <Lock className="h-4 w-4 text-amber-500" />
                Private Observer Notes
              </h2>
              <p className="text-xs text-slate-500">
                Confidential notes visible to assigned Faculty and Super Admin only — never shown to students.
              </p>
            </div>
            <Badge tone="warning">Private · Admin Visible</Badge>
          </div>

          <form onSubmit={handleAddPrivateNote} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <Select
                value={noteTargetStudentId}
                onChange={(e) => setNoteTargetStudentId(e.target.value)}
              >
                <option value="">General Session Observation</option>
                {session.participants.map((p) => (
                  <option key={p.id} value={p.id}>
                    Student: {p.name}
                  </option>
                ))}
              </Select>
              <div className="sm:col-span-2">
                <Input
                  placeholder="Write private note (e.g. Strong leadership, interrupted once, needs follow-up)..."
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  required
                />
              </div>
            </div>
            <Button type="submit" size="sm" variant="secondary" loading={savingNote}>
              Save Private Note
            </Button>
          </form>

          {(session.privateNotes ?? []).length === 0 ? (
            <p className="text-xs text-slate-500">No private notes recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {(session.privateNotes ?? []).map((note) => (
                <div
                  key={note.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-amber-200/80 bg-amber-50/40 p-3 text-sm dark:border-amber-900/50 dark:bg-amber-950/20"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-zinc-900 dark:text-white">
                        {note.authorName ?? 'Faculty'}
                      </span>
                      <Badge tone={note.studentId ? 'info' : 'neutral'}>
                        {note.studentName ? `About: ${note.studentName}` : 'General'}
                      </Badge>
                      <span className="text-[11px] text-slate-500">
                        {new Date(note.updatedAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap text-xs text-zinc-700 dark:text-zinc-300">
                      {note.content}
                    </p>
                  </div>
                  {user && note.authorId === user.id && (
                    <button
                      type="button"
                      onClick={() => handleDeleteNote(note.id)}
                      aria-label="Delete private note"
                      className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </PortalShellLayout>
  );
}

'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  AttemptAnswerDTO,
  AttemptStatus,
  QuestionSubType,
  RoundAttemptDTO,
} from '@mock/types';
import { Badge, ExamWorkspaceSkeleton, useToast } from '@mock/ui';
import { ListeningPlayer } from '@/components/organisms/communication/ListeningPlayer';
import { ReadingPassagePane } from '@/components/organisms/communication/ReadingPassagePane';
import { SpeakingRecorder } from '@/components/organisms/communication/SpeakingRecorder';
import { WritingEditor } from '@/components/organisms/communication/WritingEditor';
import { isAttemptAnswerCompleted } from '@/components/organisms/exam/QuestionPalette';
import { UnstopExamShell } from '@/components/templates/UnstopExamShell';
import { useAutosave } from '@/hooks/useAutosave';
import { useQuestionTimer } from '@/hooks/useQuestionTimer';
import { useServerTimer } from '@/hooks/useServerTimer';
import { useSubmittedQuestions } from '@/hooks/useSubmittedQuestions';
import { attemptService } from '@/services/attempt.service';

export default function Round1CommunicationExamPage() {
  const params = useParams<{ attemptId: string }>();
  const router = useRouter();
  const { pushToast } = useToast();

  const [attempt, setAttempt] = useState<RoundAttemptDTO | null>(null);
  const [answers, setAnswers] = useState<AttemptAnswerDTO[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    attemptService
      .getById(params.attemptId)
      .then((data) => {
        if (data.status !== AttemptStatus.IN_PROGRESS) {
          router.replace(`/student/results/${params.attemptId}`);
          return;
        }
        setAttempt(data);
        setAnswers(data.answers.map((a, i) => (i === 0 ? { ...a, visited: true } : a)));
      })
      .catch((err) => pushToast(err instanceof Error ? err.message : 'Failed to load', 'error'))
      .finally(() => setLoading(false));
  }, [params.attemptId, router, pushToast]);

  const { submittedIndices, markSubmitted } = useSubmittedQuestions(attempt?.id);

  useQuestionTimer(Boolean(attempt), currentIdx, setAnswers);

  const { saving, lastSavedAt, saveError, flushSave } = useAutosave(
    attempt?.id,
    answers,
    Boolean(attempt)
  );

  const handleSubmit = useCallback(async () => {
    if (!attempt || submitting) return;
    setSubmitting(true);
    try {
      await flushSave();
      await attemptService.submit(attempt.id);
      pushToast('Round 1 submitted (L/R graded, S/W queued for faculty)', 'success');
      router.replace(`/student/results/${attempt.id}`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to submit', 'error');
      setSubmitting(false);
    }
  }, [attempt, submitting, flushSave, pushToast, router]);

  const { remainingSeconds } = useServerTimer(
    attempt?.expiresAt,
    attempt?.serverNow,
    handleSubmit
  );

  if (loading || !attempt) {
    return (
      <ExamWorkspaceSkeleton
        mode="mcq"
        label="Loading Round 1 Communication workspace..."
      />
    );
  }

  const currentQuestion = attempt.questions[currentIdx];
  const currentAnswer = answers[currentIdx];
  const total = attempt.questions.length;
  const roundsHref = attempt.mockSessionId
    ? `/student/mock/${attempt.mockSessionId}`
    : '/student/assessments';
  const backLabel = attempt.mockSessionId ? 'Back to Assessment Rounds' : 'Back to Rounds';

  const selectTask = (index: number) => {
    if (index < 0 || index >= total) return;
    setCurrentIdx(index);
    setAnswers((prev) =>
      prev.map((a, idx) => (idx === index ? { ...a, visited: true } : a))
    );
  };

  const handleToggleMark = () => {
    setAnswers((prev) =>
      prev.map((a, idx) =>
        idx === currentIdx ? { ...a, markedForReview: !a.markedForReview } : a
      )
    );
  };

  const handleBackToRounds = async () => {
    await flushSave().catch(() => undefined);
    router.push(roundsHref);
  };

  const updateCurrentAnswer = (patch: Partial<AttemptAnswerDTO>) => {
    setAnswers((prev) =>
      prev.map((a, idx) => (idx === currentIdx ? { ...a, ...patch, visited: true } : a))
    );
  };

  const handleSubmitCurrent = () => {
    if (!isAttemptAnswerCompleted(currentAnswer)) return;
    markSubmitted(currentIdx);
    flushSave().catch(() => undefined);
    if (currentIdx < total - 1) {
      selectTask(currentIdx + 1);
    } else {
      pushToast('Task response saved. Click Finish to submit Round 1.', 'success');
    }
  };

  const handleSkip = () => {
    if (currentIdx < total - 1) {
      selectTask(currentIdx + 1);
    } else {
      const nextPending = answers.findIndex(
        (a, idx) => idx !== currentIdx && (!isAttemptAnswerCompleted(a) || !submittedIndices.has(idx))
      );
      selectTask(nextPending >= 0 ? nextPending : 0);
    }
  };

  const leftContent = currentQuestion ? (
    <div className="space-y-4">
      <div className="space-y-2">
        <h2 className="text-base font-bold tracking-tight text-zinc-950 dark:text-white">
          {currentQuestion.title}
        </h2>
        <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-zinc-700 dark:text-zinc-300">
          {currentQuestion.prompt}
        </p>
      </div>

      {currentQuestion.subType === QuestionSubType.LISTENING && (
        <ListeningPlayer
          attemptId={attempt.id}
          question={currentQuestion}
          initialPlayCount={currentAnswer?.audioPlayCount ?? 0}
          subAnswers={currentAnswer?.subAnswers ?? {}}
          onSubAnswerChange={(subId, value) =>
            updateCurrentAnswer({
              subAnswers: { ...(currentAnswer?.subAnswers ?? {}), [subId]: value },
            })
          }
          onPlayCountChange={(audioPlayCount) => updateCurrentAnswer({ audioPlayCount })}
          renderPart="audio"
        />
      )}

      {currentQuestion.subType === QuestionSubType.READING && (
        <ReadingPassagePane
          question={currentQuestion}
          subAnswers={currentAnswer?.subAnswers ?? {}}
          onSubAnswerChange={(subId, value) =>
            updateCurrentAnswer({
              subAnswers: { ...(currentAnswer?.subAnswers ?? {}), [subId]: value },
            })
          }
          renderPart="passage"
        />
      )}

      {currentQuestion.subType === QuestionSubType.SPEAKING && (
        <SpeakingRecorder
          question={currentQuestion}
          savedAudioAssetId={currentAnswer?.audioAssetId}
          onUploaded={(assetId) => updateCurrentAnswer({ audioAssetId: assetId })}
          renderPart="prompt"
        />
      )}

      {currentQuestion.subType === QuestionSubType.WRITING && (
        <div className="space-y-2.5 rounded-xl border border-zinc-200 bg-white p-4 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold uppercase tracking-wider text-zinc-500">
              Writing Guidelines
            </span>
            <Badge tone="info" className="font-mono">
              Target: {currentQuestion.wordLimitMin ?? 0}–{currentQuestion.wordLimitMax ?? 500} words
            </Badge>
          </div>
          <p className="leading-relaxed">
            Organize your response cleanly with greeting/opening, body paragraphs, and concise conclusion. Your writing is evaluated by faculty against the official rubric.
          </p>
        </div>
      )}
    </div>
  ) : null;

  const rightContent = currentQuestion ? (
    <div className="flex h-full flex-col px-6 py-5 lg:px-8">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-base font-bold text-zinc-900 dark:text-white">
          Answer
        </h2>
        <Badge tone="neutral" className="text-[11px]">
          {currentQuestion.subType === QuestionSubType.SPEAKING
            ? 'Voice Recording'
            : currentQuestion.subType === QuestionSubType.WRITING
              ? 'Written Task'
              : 'Auto-Graded'}
        </Badge>
      </div>

      {currentQuestion.subType === QuestionSubType.LISTENING && (
        <ListeningPlayer
          attemptId={attempt.id}
          question={currentQuestion}
          initialPlayCount={currentAnswer?.audioPlayCount ?? 0}
          subAnswers={currentAnswer?.subAnswers ?? {}}
          onSubAnswerChange={(subId, value) =>
            updateCurrentAnswer({
              subAnswers: { ...(currentAnswer?.subAnswers ?? {}), [subId]: value },
            })
          }
          renderPart="questions"
        />
      )}

      {currentQuestion.subType === QuestionSubType.READING && (
        <ReadingPassagePane
          question={currentQuestion}
          subAnswers={currentAnswer?.subAnswers ?? {}}
          onSubAnswerChange={(subId, value) =>
            updateCurrentAnswer({
              subAnswers: { ...(currentAnswer?.subAnswers ?? {}), [subId]: value },
            })
          }
          renderPart="questions"
        />
      )}

      {currentQuestion.subType === QuestionSubType.SPEAKING && (
        <SpeakingRecorder
          question={currentQuestion}
          savedAudioAssetId={currentAnswer?.audioAssetId}
          onUploaded={(assetId) => updateCurrentAnswer({ audioAssetId: assetId })}
          renderPart="recorder"
        />
      )}

      {currentQuestion.subType === QuestionSubType.WRITING && (
        <div className="overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800">
          <WritingEditor
            question={currentQuestion}
            text={currentAnswer?.textAnswer ?? ''}
            onChange={(textAnswer) => updateCurrentAnswer({ textAnswer })}
            borderless
          />
        </div>
      )}
    </div>
  ) : null;

  return (
    <UnstopExamShell
      roundTitle="Round 1 · Communication (LSRW)"
      attemptId={attempt.id}
      proctoringPolicy={attempt.proctoringPolicy}
      remainingSeconds={remainingSeconds}
      saving={saving}
      lastSavedAt={lastSavedAt}
      saveError={saveError}
      onRetrySave={() => void flushSave().catch(() => undefined)}
      questions={attempt.questions}
      answers={answers}
      currentIndex={currentIdx}
      submittedIndices={submittedIndices}
      canSubmitCurrent={isAttemptAnswerCompleted(currentAnswer)}
      onSelectQuestion={selectTask}
      onToggleRevisit={handleToggleMark}
      onPrevious={() => selectTask(currentIdx - 1)}
      onSkip={handleSkip}
      onSubmitCurrent={handleSubmitCurrent}
      onFinishRound={handleSubmit}
      submittingRound={submitting}
      backLabel={backLabel}
      onBackToRounds={handleBackToRounds}
      splitRatio="6-6"
      leftContent={leftContent}
      rightContent={rightContent}
    />
  );
}

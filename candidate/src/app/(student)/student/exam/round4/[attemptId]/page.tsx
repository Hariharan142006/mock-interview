'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Lightbulb } from 'lucide-react';
import {
  AttemptAnswerDTO,
  AttemptStatus,
  ProgrammingLanguage,
  RoundAttemptDTO,
} from '@mock/types';
import { Badge, Button, ExamWorkspaceSkeleton, useToast } from '@mock/ui';
import { PromptImagePreview } from '@/components/molecules/PromptImagePreview';
import {
  MonacoCodeWorkspace,
  MonacoCodeWorkspaceHandle,
} from '@/components/organisms/coding/MonacoCodeWorkspace';
import { isAttemptAnswerCompleted } from '@/components/organisms/exam/QuestionPalette';
import { UnstopExamShell } from '@/components/templates/UnstopExamShell';
import { useAutosave } from '@/hooks/useAutosave';
import { useQuestionTimer } from '@/hooks/useQuestionTimer';
import { useServerTimer } from '@/hooks/useServerTimer';
import { useSubmittedQuestions } from '@/hooks/useSubmittedQuestions';
import { attemptService } from '@/services/attempt.service';

export default function Round4DebuggingPage() {
  const params = useParams<{ attemptId: string }>();
  const router = useRouter();
  const { pushToast } = useToast();

  const [attempt, setAttempt] = useState<RoundAttemptDTO | null>(null);
  const [answers, setAnswers] = useState<AttemptAnswerDTO[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [hints, setHints] = useState<
    Array<{ questionId: string; hintIndex: number; hintText: string; penalty: number }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submittingCurrent, setSubmittingCurrent] = useState(false);
  const [unlockingHint, setUnlockingHint] = useState(false);
  const codeWorkspaceRef = useRef<MonacoCodeWorkspaceHandle | null>(null);
  const dirtyCodeQIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    attemptService
      .getById(params.attemptId)
      .then((data) => {
        if (data.status !== AttemptStatus.IN_PROGRESS) {
          router.replace(`/student/results/${params.attemptId}`);
          return;
        }
        setAttempt(data);
        setAnswers(
          data.answers.map((a, idx) => (idx === 0 ? { ...a, visited: true } : a))
        );
        setHints(data.hintsUsed ?? []);
      })
      .catch((err) => pushToast(err instanceof Error ? err.message : 'Failed to load', 'error'))
      .finally(() => setLoading(false));
  }, [params.attemptId, router, pushToast]);

  const initialSubmittedIndices = useMemo(() => {
    if (!attempt?.codeSubmissions?.length) return [];
    const submittedQIds = new Set(attempt.codeSubmissions.map((c) => c.questionId));
    return attempt.questions
      .map((q, idx) => (submittedQIds.has(q.id) ? idx : -1))
      .filter((idx) => idx >= 0);
  }, [attempt]);

  const { submittedIndices, markSubmitted } = useSubmittedQuestions(
    attempt?.id,
    initialSubmittedIndices
  );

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
      pushToast('Debugging round submitted', 'success');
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
        mode="split"
        label="Loading Round 4 Debugging workspace..."
      />
    );
  }

  const currentQuestion = attempt.questions[currentIdx];
  const currentAnswer = answers[currentIdx];
  const total = attempt.questions.length;
  const currentHints = hints.filter((h) => h.questionId === currentQuestion?.id);
  const totalHintsForQ = currentQuestion?.hintsCount ?? 0;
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

  const handleUnlockHint = async () => {
    if (!currentQuestion) return;
    setUnlockingHint(true);
    try {
      const res = await attemptService.unlockDebugHint(attempt.id, currentQuestion.id);
      setHints((prev) => [
        ...prev,
        {
          questionId: currentQuestion.id,
          hintIndex: res.hintIndex,
          hintText: res.hintText,
          penalty: res.penalty,
        },
      ]);
      pushToast(`Hint unlocked (-${res.penalty} penalty)`, 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'No hints available', 'error');
    } finally {
      setUnlockingHint(false);
    }
  };

  const handleSubmitCurrent = async () => {
    if (!currentQuestion || !isAttemptAnswerCompleted(currentAnswer)) return;
    const needsServerSubmit =
      !submittedIndices.has(currentIdx) ||
      dirtyCodeQIdsRef.current.has(currentQuestion.id);
    if (needsServerSubmit && codeWorkspaceRef.current) {
      setSubmittingCurrent(true);
      try {
        const res = await codeWorkspaceRef.current.submitCode();
        if (!res) return;
      } finally {
        setSubmittingCurrent(false);
      }
    }
    markSubmitted(currentIdx);
    flushSave().catch(() => undefined);
    if (currentIdx < total - 1) {
      selectTask(currentIdx + 1);
    } else {
      pushToast('Fix submitted. Click Finish to review summary and end Round 4.', 'success');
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
    <div className="space-y-5">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {currentQuestion.language && (
            <Badge tone="info">{currentQuestion.language.toUpperCase()}</Badge>
          )}
          <span className="rounded-md bg-amber-100/80 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            Debugging Task
          </span>
        </div>
        <h2 className="text-lg font-bold tracking-tight text-zinc-950 dark:text-white">
          {currentQuestion.title}
        </h2>
        <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-zinc-700 dark:text-zinc-300">
          {currentQuestion.prompt}
        </p>
        <PromptImagePreview
          assetId={currentQuestion.imageAssetId}
          alt={currentQuestion.title}
        />
      </div>

      {currentQuestion.constraints && (
        <div className="space-y-1.5 rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
            Constraints
          </p>
          <p className="whitespace-pre-wrap font-mono text-xs text-zinc-700 dark:text-zinc-300">
            {currentQuestion.constraints}
          </p>
        </div>
      )}

      {(currentQuestion.sampleCases ?? []).length > 0 && (
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
            Expected Test Case Behavior
          </h3>
          {(currentQuestion.sampleCases ?? []).map((sc, sIdx) => (
            <div
              key={sIdx}
              className="space-y-2 rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <p className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                Sample Case {sIdx + 1}
              </p>
              <div className="grid gap-2 font-mono text-xs sm:grid-cols-2">
                <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-950">
                  <p className="mb-1 text-[10px] font-bold uppercase text-zinc-400">Input</p>
                  <pre className="whitespace-pre-wrap break-words">
                    {sc.input || '(empty)'}
                  </pre>
                </div>
                <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-950">
                  <p className="mb-1 text-[10px] font-bold uppercase text-zinc-400">
                    Expected Output
                  </p>
                  <pre className="whitespace-pre-wrap break-words">{sc.expectedOutput}</pre>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Debugging Hints inside Left Panel */}
      <div className="space-y-3 rounded-xl border border-amber-200/90 bg-amber-50/50 p-4 dark:border-amber-900/50 dark:bg-amber-950/20">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
            <Lightbulb className="h-4 w-4 text-amber-500" />
            Debugging Hints
          </span>
          <Badge tone="warning">
            {currentHints.length}/{totalHintsForQ}
          </Badge>
        </div>

        {currentHints.map((h) => (
          <div
            key={h.hintIndex}
            className="rounded-lg border border-amber-200 bg-white p-2.5 text-xs text-amber-900 dark:border-amber-900 dark:bg-zinc-950 dark:text-amber-100"
          >
            <p className="font-semibold">
              Hint {h.hintIndex + 1} (-{h.penalty} pts penalty)
            </p>
            <p className="mt-1">{h.hintText}</p>
          </div>
        ))}

        <Button
          type="button"
          size="sm"
          variant="outline"
          className="w-full"
          loading={unlockingHint}
          disabled={currentHints.length >= totalHintsForQ}
          onClick={handleUnlockHint}
        >
          {currentHints.length >= totalHintsForQ
            ? 'No More Hints'
            : 'Unlock Next Hint (Penalty Applies)'}
        </Button>
      </div>
    </div>
  ) : null;

  const rightContent = currentQuestion ? (
    <MonacoCodeWorkspace
      ref={codeWorkspaceRef}
      key={currentQuestion.id}
      attemptId={attempt.id}
      question={currentQuestion}
      roundType={attempt.roundType}
      variant="split"
      borderless
      initialCode={
        answers[currentIdx]?.textAnswer ||
        attempt.codeSubmissions?.find((c) => c.questionId === currentQuestion.id)?.code ||
        currentQuestion.buggyCode
      }
      initialLanguage={currentQuestion.language as ProgrammingLanguage | undefined}
      lockLanguage={Boolean(currentQuestion.language)}
      onCodeChange={(code) => {
        dirtyCodeQIdsRef.current.add(currentQuestion.id);
        setAnswers((prev) =>
          prev.map((a, idx) =>
            idx === currentIdx ? { ...a, textAnswer: code, visited: true } : a
          )
        );
      }}
      onExecutionComplete={(_res, isSubmit) => {
        if (isSubmit) {
          dirtyCodeQIdsRef.current.delete(currentQuestion.id);
          markSubmitted(currentIdx);
        }
      }}
    />
  ) : null;

  return (
    <UnstopExamShell
      roundTitle="Round 4 · Debugging"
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
      submittingCurrent={submittingCurrent}
      onFinishRound={handleSubmit}
      submittingRound={submitting}
      backLabel={backLabel}
      onBackToRounds={handleBackToRounds}
      splitRatio="5-7"
      leftContent={leftContent}
      rightContent={rightContent}
    />
  );
}

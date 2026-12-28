'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AttemptAnswerDTO,
  AttemptStatus,
  ProgrammingLanguage,
  QuestionSubType,
  RoundAttemptDTO,
  ROUND_LABELS,
} from '@mock/types';
import { ExamWorkspaceSkeleton, useToast } from '@mock/ui';
import { cn } from '@mock/utils';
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

export const McqExamRunner: React.FC<{ attemptId: string }> = ({ attemptId }) => {
  const router = useRouter();
  const { pushToast } = useToast();

  const [attempt, setAttempt] = useState<RoundAttemptDTO | null>(null);
  const [answers, setAnswers] = useState<AttemptAnswerDTO[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [activeSection, setActiveSection] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submittingCurrent, setSubmittingCurrent] = useState(false);

  const codeWorkspaceRef = useRef<MonacoCodeWorkspaceHandle | null>(null);
  const dirtyCodeQIdsRef = useRef<Set<string>>(new Set());
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    attemptService
      .getById(attemptId)
      .then((data) => {
        if (data.status !== AttemptStatus.IN_PROGRESS) {
          router.replace(`/student/results/${attemptId}`);
          return;
        }
        setAttempt(data);
        const initial = data.answers.map((a, idx) =>
          idx === 0 ? { ...a, visited: true } : a
        );
        setAnswers(initial);
      })
      .catch((err) => {
        pushToast(err instanceof Error ? err.message : 'Failed to load exam', 'error');
      })
      .finally(() => setLoading(false));
  }, [attemptId, router, pushToast]);

  const initialSubmittedIndices = useMemo(() => {
    if (!attempt?.codeSubmissions?.length) return [];
    const submittedQIds = new Set(attempt.codeSubmissions.map((c) => c.questionId));
    return attempt.questions
      .map((q, idx) => (submittedQIds.has(q.id) ? idx : -1))
      .filter((idx) => idx >= 0);
  }, [attempt]);

  const { submittedIndices, markSubmitted, unmarkSubmitted } = useSubmittedQuestions(
    attempt?.id,
    initialSubmittedIndices
  );

  // Track time spent on active question every second
  useQuestionTimer(Boolean(attempt), currentIdx, setAnswers);

  const { saving, lastSavedAt, saveError, flushSave } = useAutosave(
    attempt?.id,
    answers,
    Boolean(attempt)
  );

  const handleSubmit = useCallback(
    async (allowOnExpiry = false) => {
      if (!attempt || submitting) return;
      setSubmitting(true);
      try {
        const activeQ = attempt.questions[currentIdx];
        if (
          !allowOnExpiry &&
          activeQ?.subType === QuestionSubType.CODING &&
          codeWorkspaceRef.current &&
          (!submittedIndices.has(currentIdx) || dirtyCodeQIdsRef.current.has(activeQ.id))
        ) {
          await codeWorkspaceRef.current.submitCode();
        }
        try {
          await flushSave();
        } catch (saveErr) {
          if (!allowOnExpiry) {
            pushToast(
              saveErr instanceof Error
                ? `Save failed before finish: ${saveErr.message}. Click Retry Save or Finish again.`
                : 'Unable to save latest answers before finishing.',
              'error'
            );
            setSubmitting(false);
            return;
          }
        }
        await attemptService.submit(attempt.id);
        pushToast('Test submitted successfully', 'success');
        router.replace(`/student/results/${attempt.id}`);
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'Submission failed', 'error');
        setSubmitting(false);
      }
    },
    [attempt, currentIdx, submittedIndices, submitting, flushSave, pushToast, router]
  );

  const handleExpirySubmit = useCallback(() => {
    void handleSubmit(true);
  }, [handleSubmit]);

  const handleFinishRound = useCallback(() => {
    void handleSubmit(false);
  }, [handleSubmit]);

  const { remainingSeconds } = useServerTimer(
    attempt?.expiresAt,
    attempt?.serverNow,
    handleExpirySubmit
  );

  const sections = useMemo(() => {
    if (!attempt) return [];
    const set = new Set<string>();
    attempt.questions.forEach((q) => {
      if (q.section) set.add(q.section);
    });
    return Array.from(set);
  }, [attempt]);

  const selectQuestion = (index: number) => {
    if (!attempt || index < 0 || index >= attempt.questions.length) return;
    setCurrentIdx(index);
    setAnswers((prev) =>
      prev.map((a, idx) => (idx === index ? { ...a, visited: true } : a))
    );
  };

  if (loading || !attempt) {
    return (
      <ExamWorkspaceSkeleton
        mode="mcq"
        label="Loading assessment workspace and server timer..."
      />
    );
  }

  const currentQuestion = attempt.questions[currentIdx];
  const currentAnswer = answers[currentIdx];
  const total = attempt.questions.length;
  const isCodingQuestion = currentQuestion?.subType === QuestionSubType.CODING;
  const roundsHref = attempt.mockSessionId
    ? `/student/mock/${attempt.mockSessionId}`
    : '/student/assessments';
  const backLabel = attempt.mockSessionId ? 'Back to Assessment Rounds' : 'Back to Rounds';

  const handleBackToRounds = async () => {
    await flushSave().catch(() => undefined);
    router.push(roundsHref);
  };

  const handleSelectOption = (optIdx: number) => {
    setAnswers((prev) =>
      prev.map((a, idx) =>
        idx === currentIdx ? { ...a, selectedOptionIndex: optIdx, visited: true } : a
      )
    );
  };

  const handleToggleMark = () => {
    setAnswers((prev) =>
      prev.map((a, idx) =>
        idx === currentIdx ? { ...a, markedForReview: !a.markedForReview } : a
      )
    );
  };

  const handleClearResponse = () => {
    unmarkSubmitted(currentIdx);
    setAnswers((prev) =>
      prev.map((a, idx) =>
        idx === currentIdx ? { ...a, selectedOptionIndex: null } : a
      )
    );
  };

  const handleSubmitCurrent = async () => {
    if (!currentQuestion || !isAttemptAnswerCompleted(currentAnswer)) return;
    if (isCodingQuestion) {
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
    }
    markSubmitted(currentIdx);
    flushSave().catch(() => undefined);
    if (currentIdx < total - 1) {
      selectQuestion(currentIdx + 1);
    } else {
      pushToast('Response submitted. Click Finish to review your Question Summary.', 'success');
    }
  };

  const handleSkip = () => {
    if (currentIdx < total - 1) {
      selectQuestion(currentIdx + 1);
    } else {
      // Loop to first skipped or unsubmitted question if available
      const nextPending = answers.findIndex(
        (a, idx) => idx !== currentIdx && (!isAttemptAnswerCompleted(a) || !submittedIndices.has(idx))
      );
      if (nextPending >= 0) {
        selectQuestion(nextPending);
      } else {
        selectQuestion(0);
      }
    }
  };

  const leftContent = currentQuestion ? (
    <div className="space-y-5">
      <div className="space-y-3">
        {(currentQuestion.section || (currentQuestion.topics ?? []).length > 0) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {currentQuestion.section && (
              <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                {currentQuestion.section}
              </span>
            )}
            {(currentQuestion.topics ?? []).map((tag) => (
              <span
                key={tag}
                className="rounded-md bg-zinc-200/70 px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
              >
                {tag}
              </span>
            ))}
          </div>
        )}

        {isCodingQuestion && (
          <h2 className="text-lg font-bold tracking-tight text-zinc-950 dark:text-white">
            {currentQuestion.title}
          </h2>
        )}

        <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-zinc-800 dark:text-zinc-200">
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
            Constraints / Note
          </p>
          <p className="whitespace-pre-wrap font-mono text-xs text-zinc-700 dark:text-zinc-300">
            {currentQuestion.constraints}
          </p>
        </div>
      )}

      {isCodingQuestion && (currentQuestion.sampleCases ?? []).length > 0 && (
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
            Sample Test Cases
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
                  <p className="mb-1 text-[10px] font-bold uppercase text-zinc-400">Output</p>
                  <pre className="whitespace-pre-wrap break-words">
                    {sc.expectedOutput}
                  </pre>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  ) : null;

  const rightContent = currentQuestion ? (
    isCodingQuestion ? (
      <MonacoCodeWorkspace
        ref={codeWorkspaceRef}
        key={currentQuestion.id}
        attemptId={attempt.id}
        question={currentQuestion}
        roundType={attempt.roundType}
        variant="split"
        borderless
        initialCode={
          currentAnswer?.textAnswer ||
          attempt.codeSubmissions?.find((c) => c.questionId === currentQuestion.id)?.code
        }
        initialLanguage={
          attempt.codeSubmissions?.find((c) => c.questionId === currentQuestion.id)
            ?.language as ProgrammingLanguage | undefined
        }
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
    ) : (
      <div className="flex h-full flex-col px-6 py-5 lg:px-8">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-zinc-900 dark:text-white">Answer</h2>
          {currentAnswer?.selectedOptionIndex !== undefined &&
            currentAnswer?.selectedOptionIndex !== null && (
            <button
              type="button"
              onClick={handleClearResponse}
              className="text-xs font-medium text-zinc-500 transition-colors hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400"
            >
              Clear Response
            </button>
          )}
        </div>

        <div role="radiogroup" aria-label="Answer options" className="space-y-3">
          {(currentQuestion.options ?? []).map((opt, oIdx, allOpts) => {
            const isSelected = currentAnswer?.selectedOptionIndex === oIdx;
            const isDefaultFocus =
              currentAnswer?.selectedOptionIndex == null && oIdx === 0;
            return (
              <button
                key={oIdx}
                ref={(el) => {
                  optionRefs.current[oIdx] = el;
                }}
                type="button"
                role="radio"
                aria-checked={isSelected}
                tabIndex={isSelected || isDefaultFocus ? 0 : -1}
                onClick={() => handleSelectOption(oIdx)}
                onKeyDown={(e) => {
                  if (allOpts.length === 0) return;
                  let nextIdx: number | null = null;
                  if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
                    nextIdx = (oIdx + 1) % allOpts.length;
                  } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
                    nextIdx = (oIdx - 1 + allOpts.length) % allOpts.length;
                  }
                  if (nextIdx !== null) {
                    e.preventDefault();
                    handleSelectOption(nextIdx);
                    optionRefs.current[nextIdx]?.focus();
                  }
                }}
                className={cn(
                  'flex w-full items-center gap-3.5 rounded-xl border px-4 py-3.5 text-left text-sm transition-all',
                  isSelected
                    ? 'border-[#0073E6] bg-blue-50/50 text-zinc-950 ring-1 ring-[#0073E6] dark:border-blue-500 dark:bg-blue-950/35 dark:text-white'
                    : 'border-zinc-200 bg-white text-zinc-800 hover:border-zinc-300 hover:bg-zinc-50/70 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:bg-zinc-900'
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 transition-colors',
                    isSelected
                      ? 'border-[#0073E6] bg-[#0073E6] dark:border-blue-500 dark:bg-blue-500'
                      : 'border-zinc-400 dark:border-zinc-600'
                  )}
                >
                  {isSelected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                </span>
                <span className="leading-relaxed">{opt}</span>
              </button>
            );
          })}
        </div>
      </div>
    )
  ) : null;

  return (
    <UnstopExamShell
      roundTitle={`Round ${attempt.roundType} · ${ROUND_LABELS[attempt.roundType]}`}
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
      onSelectQuestion={selectQuestion}
      onToggleRevisit={handleToggleMark}
      onPrevious={() => selectQuestion(currentIdx - 1)}
      onSkip={handleSkip}
      onSubmitCurrent={handleSubmitCurrent}
      submittingCurrent={submittingCurrent}
      onFinishRound={handleFinishRound}
      submittingRound={submitting}
      backLabel={backLabel}
      onBackToRounds={handleBackToRounds}
      sections={sections}
      activeSection={activeSection}
      onSelectSection={(sec) => {
        setActiveSection(sec);
        if (sec !== 'ALL') {
          const firstIdx = attempt.questions.findIndex((q) => q.section === sec);
          if (firstIdx >= 0) selectQuestion(firstIdx);
        }
      }}
      splitRatio={isCodingQuestion ? '5-7' : '6-6'}
      leftContent={leftContent}
      rightContent={rightContent}
    />
  );
};

'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Bot, ChevronDown, ChevronUp } from 'lucide-react';
import {
  AttemptAnswerDTO,
  AttemptStatus,
  ProgrammingLanguage,
  RoundAttemptDTO,
} from '@mock/types';
import { Badge, Button, ExamWorkspaceSkeleton, useToast } from '@mock/ui';
import { AIChatAssistantPanel } from '@/components/organisms/coding/AIChatAssistantPanel';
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
import { aiCodingService } from '@/services/aiCoding.service';
import { attemptService } from '@/services/attempt.service';

export default function Round5AIAssistedCodingPage() {
  const params = useParams<{ attemptId: string }>();
  const router = useRouter();
  const { pushToast } = useToast();

  const [attempt, setAttempt] = useState<RoundAttemptDTO | null>(null);
  const [answers, setAnswers] = useState<AttemptAnswerDTO[]>([]);
  const [editorCode, setEditorCode] = useState('');
  const [editorLang, setEditorLang] = useState<ProgrammingLanguage>(ProgrammingLanguage.PYTHON);
  const [editorVersion, setEditorVersion] = useState(0);
  const [specExpanded, setSpecExpanded] = useState(true);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submittingCurrent, setSubmittingCurrent] = useState(false);

  const editTimerRef = useRef<NodeJS.Timeout | null>(null);
  const codeWorkspaceRef = useRef<MonacoCodeWorkspaceHandle | null>(null);
  const codeDirtyRef = useRef(false);

  useEffect(() => {
    attemptService
      .getById(params.attemptId)
      .then((data) => {
        if (data.status !== AttemptStatus.IN_PROGRESS) {
          router.replace(`/student/results/${params.attemptId}`);
          return;
        }
        setAttempt(data);
        setAnswers(data.answers.map((a, idx) => (idx === 0 ? { ...a, visited: true } : a)));
        const savedCode =
          data.answers[0]?.textAnswer ||
          data.codeSubmissions?.[0]?.code ||
          data.questions[0]?.starterCodeByLang?.python ||
          '';
        setEditorCode(savedCode);
      })
      .catch((err) => pushToast(err instanceof Error ? err.message : 'Failed to load', 'error'))
      .finally(() => setLoading(false));
  }, [params.attemptId, router, pushToast]);

  const initialSubmittedIndices = useMemo(() => {
    if (!attempt?.codeSubmissions?.length) return [];
    return [0];
  }, [attempt]);

  const { submittedIndices, markSubmitted } = useSubmittedQuestions(
    attempt?.id,
    initialSubmittedIndices
  );

  useQuestionTimer(Boolean(attempt), 0, setAnswers);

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
      pushToast('Round 5 submitted & evaluated', 'success');
      router.replace(`/student/results/${attempt.id}`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Submission failed', 'error');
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
        label="Loading Round 5 AI-Assisted Coding workspace..."
      />
    );
  }

  const question = attempt.questions[0];
  const currentAnswer = answers[0];
  const roundsHref = attempt.mockSessionId
    ? `/student/mock/${attempt.mockSessionId}`
    : '/student/assessments';
  const backLabel = attempt.mockSessionId ? 'Back to Assessment Rounds' : 'Back to Rounds';

  const handleBackToRounds = async () => {
    await flushSave().catch(() => undefined);
    router.push(roundsHref);
  };

  const handleToggleMark = () => {
    setAnswers((prev) =>
      prev.map((a, idx) =>
        idx === 0 ? { ...a, markedForReview: !a.markedForReview } : a
      )
    );
  };

  const handleCodeChange = (nextCode: string, nextLang: ProgrammingLanguage) => {
    codeDirtyRef.current = true;
    setEditorCode(nextCode);
    setEditorLang(nextLang);
    setAnswers((prev) =>
      prev.map((a, idx) => (idx === 0 ? { ...a, textAnswer: nextCode, visited: true } : a))
    );

    if (editTimerRef.current) clearTimeout(editTimerRef.current);
    editTimerRef.current = setTimeout(() => {
      if (question) {
        aiCodingService
          .logEvent(attempt.id, {
            questionId: question.id,
            type: 'CODE_EDIT',
            codeSnapshot: nextCode,
            language: nextLang,
          })
          .catch(() => undefined);
      }
    }, 2000);
  };

  const handleSubmitCurrent = async () => {
    if (!isAttemptAnswerCompleted(currentAnswer)) return;
    if ((!submittedIndices.has(0) || codeDirtyRef.current) && codeWorkspaceRef.current) {
      setSubmittingCurrent(true);
      try {
        const res = await codeWorkspaceRef.current.submitCode();
        if (!res) return;
      } finally {
        setSubmittingCurrent(false);
      }
    }
    markSubmitted(0);
    flushSave().catch(() => undefined);
    pushToast('Solution saved. Click Finish to view summary & submit Round 5.', 'success');
  };

  const leftContent = question ? (
    <div className="flex h-full min-h-[480px] flex-col gap-3">
      {/* Specification Card */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
              <Bot className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-zinc-950 dark:text-white">
                {question.title}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Badge tone="info" className="text-[10px]">
              Outcome + AI Audit
            </Badge>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setSpecExpanded((s) => !s)}
            >
              {specExpanded ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  Hide
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  Spec
                </>
              )}
            </Button>
          </div>
        </div>

        {specExpanded && (
          <div className="mt-3 space-y-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
              {question.specText || question.prompt}
            </p>
            {question.constraints && (
              <p className="rounded-lg bg-zinc-50 px-3 py-1.5 font-mono text-xs text-zinc-600 dark:bg-zinc-950 dark:text-zinc-400">
                <strong>Constraints:</strong> {question.constraints}
              </p>
            )}
          </div>
        )}
      </div>

      {/* AI Copilot Panel */}
      <div className="min-h-[320px] flex-1">
        <AIChatAssistantPanel
          attemptId={attempt.id}
          questionId={question.id}
          currentCode={editorCode}
          language={editorLang}
          onApplyCode={(code) => {
            codeDirtyRef.current = true;
            setEditorCode(code);
            setEditorVersion((v) => v + 1);
            setAnswers((prev) =>
              prev.map((a, idx) =>
                idx === 0 ? { ...a, textAnswer: code, visited: true } : a
              )
            );
          }}
        />
      </div>
    </div>
  ) : null;

  const rightContent = question ? (
    <MonacoCodeWorkspace
      ref={codeWorkspaceRef}
      key={`${question.id}-${editorVersion}`}
      attemptId={attempt.id}
      question={question}
      roundType={attempt.roundType}
      variant="split"
      borderless
      initialCode={editorCode}
      initialLanguage={editorLang}
      onCodeChange={handleCodeChange}
      onExecutionComplete={(_res, isSubmit) => {
        if (isSubmit) {
          codeDirtyRef.current = false;
          markSubmitted(0);
        }
      }}
    />
  ) : null;

  return (
    <UnstopExamShell
      roundTitle="Round 5 · AI-Assisted Coding"
      attemptId={attempt.id}
      proctoringPolicy={attempt.proctoringPolicy}
      remainingSeconds={remainingSeconds}
      saving={saving}
      lastSavedAt={lastSavedAt}
      saveError={saveError}
      onRetrySave={() => void flushSave().catch(() => undefined)}
      questions={attempt.questions}
      answers={answers}
      currentIndex={0}
      submittedIndices={submittedIndices}
      canSubmitCurrent={isAttemptAnswerCompleted(currentAnswer)}
      onSelectQuestion={() => undefined}
      onToggleRevisit={handleToggleMark}
      onPrevious={() => undefined}
      onSkip={() => undefined}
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

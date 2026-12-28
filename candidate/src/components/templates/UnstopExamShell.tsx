'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  LayoutGrid,
  Lightbulb,
  Maximize2,
  ShieldCheck,
} from 'lucide-react';
import {
  AttemptAnswerDTO,
  ProctoringPolicyDTO,
  SanitizedQuestionDTO,
} from '@mock/types';
import { Badge, Button, Modal, ThemeToggle } from '@mock/ui';
import { cn } from '@mock/utils';
import { QuestionOverviewPopover } from '@/components/organisms/exam/QuestionOverviewPopover';
import {
  formatTimeLeftHms,
  QuestionSummaryDrawer,
} from '@/components/organisms/exam/QuestionSummaryDrawer';
import { useAuth } from '@/hooks/useAuth';
import { useProctoring } from '@/hooks/useProctoring';
import { getQuestionTileStatus } from '@/hooks/useSubmittedQuestions';

export interface UnstopExamShellProps {
  roundTitle: string;
  attemptId?: string;
  proctoringPolicy?: ProctoringPolicyDTO;
  remainingSeconds: number;
  saving: boolean;
  lastSavedAt: string | null;
  saveError: string | null;
  onRetrySave?: () => void;
  questions: SanitizedQuestionDTO[];
  answers: AttemptAnswerDTO[];
  currentIndex: number;
  submittedIndices: Set<number>;
  canSubmitCurrent: boolean;
  onSelectQuestion: (idx: number) => void;
  onToggleRevisit: () => void;
  onPrevious: () => void;
  onSkip: () => void;
  onSubmitCurrent: () => void;
  submittingCurrent?: boolean;
  onFinishRound: () => void;
  submittingRound: boolean;
  backLabel: string;
  onBackToRounds: () => void;
  sections?: string[];
  activeSection?: string;
  onSelectSection?: (sec: string) => void;
  splitRatio?: '6-6' | '5-7';
  guidelinesExtra?: React.ReactNode;
  leftContent: React.ReactNode;
  rightContent: React.ReactNode;
}

const VISIBLE_STEP_WINDOW = 8;

export const UnstopExamShell: React.FC<UnstopExamShellProps> = ({
  roundTitle,
  attemptId,
  proctoringPolicy,
  remainingSeconds,
  saving,
  lastSavedAt,
  saveError,
  onRetrySave,
  questions,
  answers,
  currentIndex,
  submittedIndices,
  canSubmitCurrent,
  onSelectQuestion,
  onToggleRevisit,
  onPrevious,
  onSkip,
  onSubmitCurrent,
  submittingCurrent = false,
  onFinishRound,
  submittingRound,
  backLabel,
  onBackToRounds,
  sections = [],
  activeSection = 'ALL',
  onSelectSection,
  splitRatio = '6-6',
  guidelinesExtra,
  leftContent,
  rightContent,
}) => {
  const router = useRouter();
  const { user } = useAuth();
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [guidelinesOpen, setGuidelinesOpen] = useState(false);

  const {
    enabled: proctoringEnabled,
    fullscreenRequired,
    blockCopyPaste,
    isFullscreen,
    cameraStatus,
    violationCount,
    maxViolations,
    tabSwitchLimit,
    autoSubmitOnViolation,
    requestFullscreen,
  } = useProctoring({
    attemptId,
    policy: proctoringPolicy,
    onForceSubmitted: () => {
      if (attemptId) router.replace(`/student/results/${attemptId}`);
    },
  });

  const total = questions.length;
  const currentQuestion = questions[currentIndex];
  const currentAnswer = answers[currentIndex];
  const isLast = currentIndex >= total - 1;
  const isUrgent = remainingSeconds > 0 && remainingSeconds <= 120;

  // Compute sliding window of question pills centered cleanly around currentIndex
  const visibleIndices = useMemo(() => {
    if (total <= VISIBLE_STEP_WINDOW) {
      return Array.from({ length: total }, (_, i) => i);
    }
    const maxStart = Math.max(0, total - VISIBLE_STEP_WINDOW);
    const start = Math.min(maxStart, Math.max(0, currentIndex - 3));
    return Array.from({ length: VISIBLE_STEP_WINDOW }, (_, i) => start + i);
  }, [total, currentIndex]);

  const enterFullscreen = () => {
    if (typeof document !== 'undefined' && document.documentElement.requestFullscreen && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => undefined);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F8FA] text-zinc-900 dark:bg-[#07080d] dark:text-zinc-100 lg:h-screen lg:overflow-hidden">
      {/* Unstop-Style Top Assessment Header */}
      <header className="relative z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-zinc-200 bg-white px-4 dark:border-zinc-800 dark:bg-zinc-950 lg:px-6">
        {/* Left: Brand + Round Name */}
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#003E85] text-white shadow-2xs dark:bg-blue-600">
            <GraduationCap className="h-4 w-4" />
          </div>
          <div className="hidden min-w-0 sm:block">
            <span className="text-sm font-extrabold tracking-tight text-[#003E85] dark:text-white">
              PlacePrep
            </span>
            <p className="truncate text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              {roundTitle}
            </p>
          </div>
        </div>

        {/* Center: Numbered Horizontal Question Stepper + Grid Overview Button */}
        <div className="relative flex items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={onPrevious}
            aria-label="Previous question"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <div className="hidden items-center gap-1.5 md:flex">
            {visibleIndices.map((idx) => {
              const ans = answers[idx];
              const isCurrent = idx === currentIndex;
              const status = getQuestionTileStatus(ans, idx, submittedIndices);
              const isMarked = Boolean(ans?.markedForReview);

              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onSelectQuestion(idx)}
                  aria-label={`Question ${idx + 1}`}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={cn(
                    'relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold transition-all',
                    isCurrent
                      ? 'bg-zinc-900 text-white shadow-sm dark:bg-white dark:text-zinc-950'
                      : status === 'submitted'
                        ? 'bg-[#00B36B] text-white hover:bg-[#00995b]'
                        : status === 'not_submitted'
                          ? 'bg-[#E54D1F] text-white hover:bg-[#cc4117]'
                          : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800/90 dark:text-zinc-300 dark:hover:bg-zinc-700'
                  )}
                >
                  {idx + 1}
                  {isMarked && (
                    <span
                      aria-hidden="true"
                      className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-amber-400 ring-1 ring-white dark:ring-zinc-950"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Mobile compact indicator */}
          <span className="inline-flex h-8 items-center rounded-lg bg-zinc-900 px-2.5 text-xs font-bold text-white dark:bg-white dark:text-zinc-950 md:hidden">
            {currentIndex + 1} / {total}
          </span>

          <button
            type="button"
            disabled={isLast}
            onClick={onSkip}
            aria-label="Next question"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setOverviewOpen((prev) => !prev)}
            aria-expanded={overviewOpen}
            aria-label="Open Question's Overview"
            className={cn(
              'ml-1 inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors',
              overviewOpen
                ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-200'
                : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800'
            )}
          >
            <span>{total}</span>
            <LayoutGrid className="h-3.5 w-3.5 opacity-80" />
          </button>

          <QuestionOverviewPopover
            open={overviewOpen}
            onClose={() => setOverviewOpen(false)}
            total={total}
            currentIndex={currentIndex}
            answers={answers}
            submittedIndices={submittedIndices}
            onSelect={onSelectQuestion}
          />
        </div>

        {/* Right: Guidelines + Time Left */}
        <div className="flex shrink-0 items-center gap-2.5">
          {attemptId && proctoringEnabled && (
            <>
              <Badge
                tone={
                  cameraStatus === 'active'
                    ? 'success'
                    : cameraStatus === 'denied' || cameraStatus === 'unsupported'
                      ? 'danger'
                      : 'neutral'
                }
                className="hidden font-mono text-[11px] xl:inline-flex"
              >
                {cameraStatus === 'active'
                  ? 'Cam Active'
                  : cameraStatus === 'denied'
                    ? 'Cam Denied'
                    : cameraStatus === 'unsupported'
                      ? 'No Cam'
                      : 'Cam Init'}
              </Badge>
              <Badge
                tone={violationCount > 0 ? 'danger' : 'neutral'}
                className="hidden font-mono text-[11px] xl:inline-flex"
              >
                <AlertTriangle className="mr-1 h-3 w-3" />
                Violations: {violationCount}/{maxViolations}
              </Badge>
            </>
          )}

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
              Time Left:
            </span>
            <div
              className={cn(
                'rounded-lg border px-3 py-1.5 font-mono text-xs font-bold tabular-nums sm:text-sm',
                isUrgent
                  ? 'animate-pulse border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-300'
                  : 'border-[#CFE2FF] bg-[#EAF3FF] text-[#005EB8] dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-300'
              )}
            >
              {formatTimeLeftHms(remainingSeconds)}
            </div>
          </div>
        </div>
      </header>

      {/* Optional Thin Section Switcher Ribbon */}
      {sections.length > 0 && onSelectSection && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-50/90 px-4 py-1.5 dark:border-zinc-800 dark:bg-zinc-900/90 lg:px-6">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSelectSection('ALL')}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-semibold transition-colors',
                activeSection === 'ALL'
                  ? 'bg-zinc-900 text-white dark:bg-blue-600'
                  : 'text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800'
              )}
            >
              All Sections ({total})
            </button>
            {sections.map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => onSelectSection(sec)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-semibold transition-colors',
                  activeSection === sec
                    ? 'bg-zinc-900 text-white dark:bg-blue-600'
                    : 'text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800'
                )}
              >
                {sec}
              </button>
            ))}
          </div>

          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            {currentQuestion?.section ? `Current Section: ${currentQuestion.section}` : ''}
          </span>
        </div>
      )}

      {/* Main Split Two-Column Workspace */}
      <main className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
        {/* LEFT PANE: Question Prompt & Metadata */}
        <section
          className={cn(
            'flex min-h-0 flex-col bg-[#F7F8FA] dark:bg-zinc-950/90',
            splitRatio === '5-7' ? 'lg:col-span-5' : 'lg:col-span-6'
          )}
        >
          {currentQuestion && (
            <>
              <div className="shrink-0 px-6 pb-3 pt-5 lg:px-8">
                {/* Row 1: Candidate Email + Marks */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="truncate text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    {user?.email ?? 'Candidate'}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-zinc-700 tabular-nums dark:text-zinc-200">
                      Marks : {Number(currentQuestion.marks ?? 0).toFixed(2)}
                    </span>
                    {currentQuestion.negativeMarks > 0 && (
                      <Badge tone="danger" className="font-mono text-[10px]">
                        -{currentQuestion.negativeMarks}
                      </Badge>
                    )}
                  </div>
                </div>

                {/* Row 2: Question N. + Re-visit Bookmark */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 pb-3 dark:border-zinc-800/80">
                  <div className="flex items-center gap-3">
                    <h1 className="text-base font-bold text-zinc-950 dark:text-white">
                      Question {currentIndex + 1}.
                    </h1>
                    <button
                      type="button"
                      onClick={onToggleRevisit}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-colors',
                        currentAnswer?.markedForReview
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                          : 'text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200'
                      )}
                    >
                      <Bookmark
                        className={cn(
                          'h-3.5 w-3.5',
                          currentAnswer?.markedForReview && 'fill-amber-500 text-amber-500'
                        )}
                      />
                      {currentAnswer?.markedForReview ? 'Re-visiting' : 'Re-visit'}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Badge tone="neutral" className="text-[10px]">
                      {currentQuestion.difficulty}
                    </Badge>
                    <Badge tone="info" className="text-[10px]">
                      {currentQuestion.subType}
                    </Badge>
                  </div>
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6 lg:px-8">
                {leftContent}
              </div>
            </>
          )}
        </section>

        {/* RIGHT PANE: Answer Choices / Coding IDE / LSRW Response */}
        <section
          className={cn(
            'flex min-h-0 flex-col border-t border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/50 lg:border-l lg:border-t-0',
            splitRatio === '5-7' ? 'lg:col-span-7' : 'lg:col-span-6'
          )}
        >
          <div className="min-h-0 flex-1 overflow-y-auto">{rightContent}</div>
        </section>
      </main>

      {/* Unstop-Style Sticky Action Footer */}
      <footer className="flex h-16 shrink-0 items-center justify-between gap-3 border-t border-zinc-200 bg-white px-4 dark:border-zinc-800 dark:bg-zinc-950 lg:px-6">
        <div className="flex items-center gap-3">
          <Button
            type="button"
            onClick={() => setSummaryOpen(true)}
            className="rounded-lg bg-[#E54D1F] px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#cc4117] focus-visible:ring-orange-500 dark:bg-[#E54D1F] dark:hover:bg-[#cc4117]"
          >
            Finish
          </Button>

          <span className="hidden items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 sm:inline-flex">
            <span
              className={cn(
                'h-2 w-2 rounded-full',
                saveError
                  ? 'bg-rose-500'
                  : saving
                    ? 'animate-pulse bg-amber-500'
                    : 'bg-emerald-500'
              )}
            />
            {saveError
              ? saveError
              : saving
                ? 'Saving...'
                : lastSavedAt
                  ? `Saved ${new Date(lastSavedAt).toLocaleTimeString()}`
                  : 'Autosave live'}
          </span>
          {saveError && onRetrySave && (
            <button
              type="button"
              onClick={onRetrySave}
              className="rounded-md border border-rose-300 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
            >
              Retry Save
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 sm:gap-4">
          <span className="hidden text-xs text-zinc-400 lg:inline">
            Candidate ID: {user?.email ?? '—'}
          </span>

          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={onPrevious}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Previous</span>
          </button>

          <button
            type="button"
            onClick={onSkip}
            className="inline-flex items-center rounded-lg px-3 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Skip
          </button>

          <button
            type="button"
            disabled={!canSubmitCurrent || submittingCurrent}
            onClick={onSubmitCurrent}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold transition-all',
              canSubmitCurrent && !submittingCurrent
                ? 'bg-[#0073E6] text-white shadow-sm hover:bg-[#005EB8]'
                : 'cursor-not-allowed bg-zinc-200/90 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500'
            )}
          >
            <span>{submittingCurrent ? 'Submitting...' : 'Submit'}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </footer>

      {/* Question Summary Slide-Over Drawer (on Finish click) */}
      <QuestionSummaryDrawer
        open={summaryOpen}
        onClose={() => setSummaryOpen(false)}
        total={total}
        answers={answers}
        submittedIndices={submittedIndices}
        remainingSeconds={remainingSeconds}
        onJumpToQuestion={onSelectQuestion}
        onConfirmFinish={onFinishRound}
        submitting={submittingRound}
        backLabel={backLabel}
        onBackToRounds={onBackToRounds}
      />

      {/* Guidelines & Proctoring Status Modal */}
      <Modal
        open={guidelinesOpen}
        onClose={() => setGuidelinesOpen(false)}
        title={`Assessment Guidelines — ${roundTitle}`}
        className="max-w-lg"
      >
        <div className="space-y-4 text-sm text-zinc-700 dark:text-zinc-300">
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/70">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-semibold text-zinc-900 dark:text-white">
                <ShieldCheck className="h-4 w-4 text-emerald-500" />
                Proctoring &amp; Integrity Monitor
              </span>
              {proctoringEnabled ? (
                <Badge tone={violationCount > 0 ? 'warning' : 'success'} className="font-mono">
                  Violations: {violationCount} / {maxViolations}
                </Badge>
              ) : (
                <Badge tone="neutral">Disabled for Assessment</Badge>
              )}
            </div>
            <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
              {!proctoringEnabled
                ? 'Proctoring enforcement is turned off for this specific assessment.'
                : `${fullscreenRequired ? 'Fullscreen is enforced. ' : ''}${
                    blockCopyPaste ? 'Copy, paste, cut & right-click are blocked. ' : ''
                  }${
                    tabSwitchLimit > 0 ? `Max ${tabSwitchLimit} tab switches allowed. ` : ''
                  }${
                    autoSubmitOnViolation
                      ? `Test auto-submits once violations reach ${maxViolations}.`
                      : `Total violations tracked up to ${maxViolations}.`
                  }`}
            </p>
          </div>

          <div className="space-y-2 text-xs leading-relaxed">
            <p className="font-bold uppercase tracking-wider text-zinc-500">
              Navigation &amp; Submission Legend
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-[3px] bg-[#00B36B]" />
                <span>Completed (Answered &amp; Submitted)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-[3px] bg-[#E54D1F]" />
                <span>Answered but not Submitted</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-[3px] bg-zinc-200 dark:bg-zinc-700" />
                <span>Skipped / Not Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-[3px] bg-zinc-900 dark:bg-white" />
                <span>Current Active Question</span>
              </div>
            </div>
            <p className="pt-1 text-zinc-500 dark:text-zinc-400">
              Answers autosave automatically every 5 seconds. Click <strong>Submit →</strong> on each question to mark it green, and click <strong>Finish</strong> when ready to end the round.
            </p>
          </div>

          {guidelinesExtra}

          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Note: Using <strong>{backLabel}</strong> saves your progress, but the server countdown
            timer keeps running until the round is submitted or expires.
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={enterFullscreen}>
                <Maximize2 className="h-3.5 w-3.5" />
                Fullscreen
              </Button>
              <ThemeToggle />
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setGuidelinesOpen(false);
                  onBackToRounds();
                }}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {backLabel}
              </Button>
              <Button type="button" size="sm" onClick={() => setGuidelinesOpen(false)}>
                Resume Test
              </Button>
            </div>
          </div>
        </div>
      </Modal>

      {/* Fullscreen Enforcement Guard Overlay */}
      {attemptId && proctoringEnabled && fullscreenRequired && !isFullscreen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Fullscreen required"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/80 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 text-center shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <Maximize2 className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-zinc-950 dark:text-white">
              Fullscreen Mode Required
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              This assessment enforces fullscreen proctoring. Enter fullscreen to continue your test
              {autoSubmitOnViolation
                ? ` — reaching ${maxViolations} violations will auto-submit your attempt.`
                : '.'}
            </p>
            <div className="mt-4 flex justify-center">
              <Badge tone={violationCount > 0 ? 'danger' : 'warning'} className="font-mono">
                Violations Logged: {violationCount} / {maxViolations}
              </Badge>
            </div>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={onBackToRounds}
              >
                <ArrowLeft className="h-4 w-4" />
                {backLabel}
              </Button>
              <Button
                type="button"
                onClick={requestFullscreen}
                className="bg-[#0073E6] text-white hover:bg-[#005EB8]"
              >
                <Maximize2 className="h-4 w-4" />
                Enter Fullscreen
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

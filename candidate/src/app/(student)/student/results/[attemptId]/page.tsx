'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Award, CheckCircle2, Clock, Download, Target, Users, XCircle } from 'lucide-react';
import { AttemptResultDTO, EvaluationStatus, QuestionSubType, ROUND_LABELS } from '@mock/types';
import { Badge, Button, Card, CardSkeleton, MetricTile, MetricTileSkeleton, useToast } from '@mock/ui';
import { MonacoDiffViewer } from '@/components/organisms/coding/MonacoDiffViewer';
import { AITimelineReplay } from '@/components/organisms/coding/AITimelineReplay';
import { PortalShellLayout } from '@/components/templates/PortalShellLayout';
import { analyticsService } from '@/services/analytics.service';
import { attemptService } from '@/services/attempt.service';

export default function AttemptResultPage() {
  const params = useParams<{ attemptId: string }>();
  const { pushToast } = useToast();
  const [result, setResult] = useState<AttemptResultDTO | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    attemptService
      .getResult(params.attemptId)
      .then(setResult)
      .catch((err) => pushToast(err instanceof Error ? err.message : 'Failed to load result', 'error'))
      .finally(() => setLoading(false));
  }, [params.attemptId, pushToast]);

  if (loading) {
    return (
      <PortalShellLayout
        title="Result Scorecard"
        subtitle="Computing score breakdown and rubric evaluations..."
      >
        <div className="space-y-6" role="status" aria-label="Loading result scorecard">
          <div className="grid gap-4 sm:grid-cols-3">
            <MetricTileSkeleton />
            <MetricTileSkeleton />
            <MetricTileSkeleton />
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <CardSkeleton lines={5} hasFooter />
            <CardSkeleton lines={5} hasFooter />
          </div>
        </div>
      </PortalShellLayout>
    );
  }

  if (!result) {
    return (
      <PortalShellLayout title="Result Scorecard">
        <Card>Result not available.</Card>
      </PortalShellLayout>
    );
  }

  const { attempt, reviews, evaluationTasks, aiSessionLog } = result;
  const backRoundsHref = attempt.mockSessionId
    ? `/student/mock/${attempt.mockSessionId}`
    : '/student/assessments';

  return (
    <PortalShellLayout
      title={`Round ${attempt.roundType} Result — ${ROUND_LABELS[attempt.roundType]}`}
      subtitle={`Attempt #${attempt.attemptNumber} · Status: ${attempt.status}`}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={backRoundsHref}>
              <Button size="sm" variant="secondary">
                <ArrowLeft className="h-4 w-4" />
                {attempt.mockSessionId ? 'Back to Assessment Rounds' : 'Back to Rounds'}
              </Button>
            </Link>
            {attempt.mockSessionId && (
              <Link href="/student/assessments">
                <Button size="sm" variant="outline">
                  All Assessments
                </Button>
              </Link>
            )}
            <Link href="/student/dashboard">
              <Button size="sm" variant="outline">
                Dashboard
              </Button>
            </Link>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              analyticsService
                .downloadStudentScorecardPdf(attempt.id)
                .catch((err) =>
                  pushToast(err instanceof Error ? err.message : 'PDF download failed', 'error')
                )
            }
          >
            <Download className="h-4 w-4" />
            Download PDF Scorecard
          </Button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricTile
            label="Final Score"
            value={`${attempt.finalScore} / ${attempt.maxPossibleScore}`}
            tone="brand"
            icon={<Award className="h-4 w-4" />}
          />
          <MetricTile
            label="Accuracy"
            value={`${attempt.metrics?.accuracyPct ?? 0}%`}
            tone="teal"
            icon={<Target className="h-4 w-4" />}
          />
          <MetricTile
            label="Avg Time / Question"
            value={`${attempt.metrics?.avgTimePerQuestionSec ?? 0}s`}
            icon={<Clock className="h-4 w-4" />}
          />
          <MetricTile
            label="Batch Percentile"
            value={
              attempt.metrics?.batchPercentile !== undefined
                ? `${attempt.metrics.batchPercentile}th`
                : 'N/A'
            }
            tone="amber"
            icon={<Users className="h-4 w-4" />}
          />
        </div>

        {attempt.sectionBreakdown.length > 0 && (
          <Card>
            <h2 className="mb-4 text-sm font-bold tracking-tight">Section-Wise Breakdown</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {attempt.sectionBreakdown.map((sec) => (
                <div
                  key={sec.section}
                  className="rounded-xl border border-zinc-200/90 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60"
                >
                  <p className="font-mono text-[11px] font-bold uppercase text-blue-600 dark:text-blue-400">
                    {sec.section}
                  </p>
                  {(sec.section === 'Speaking' || sec.section === 'Writing') &&
                  attempt.status === 'PENDING_EVAL' ? (
                    <div className="mt-2">
                      <Badge tone="warning">Pending Evaluation</Badge>
                    </div>
                  ) : (
                    <>
                      <p className="mt-1.5 text-xl font-bold tabular-nums">
                        {sec.score} / {sec.maxScore}
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        {sec.correctCount} correct · {sec.wrongCount} wrong · {sec.accuracyPct}% acc
                      </p>
                    </>
                  )}
                </div>
              ))}
            </div>
          </Card>
        )}

        {evaluationTasks && evaluationTasks.length > 0 && (
          <Card className="space-y-3">
            <h2 className="text-sm font-bold tracking-tight">
              Faculty Evaluation Status (Speaking & Writing)
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {evaluationTasks.map((task) => (
                <div
                  key={task.id}
                  className="rounded-xl border border-zinc-200/90 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60"
                >
                  <div className="flex items-center justify-between">
                    <Badge tone="info">{task.subType}</Badge>
                    <Badge
                      tone={
                        task.status === EvaluationStatus.COMPLETED ? 'success' : 'warning'
                      }
                    >
                      {task.status === EvaluationStatus.COMPLETED
                        ? `Score: ${task.finalAveragedScore}/${task.maxScore}`
                        : 'Pending Evaluation'}
                    </Badge>
                  </div>
                  <p className="mt-2 text-sm font-semibold">{task.promptTitle}</p>
                  {task.reviews.map((rev, rIdx) => (
                    <p key={rIdx} className="mt-1 text-xs text-zinc-500">
                      Reviewer {rIdx + 1}: {rev.totalScore}/{task.maxScore}
                      {rev.comment ? ` — "${rev.comment}"` : ''}
                    </p>
                  ))}
                </div>
              ))}
            </div>
          </Card>
        )}

        {aiSessionLog && <AITimelineReplay session={aiSessionLog} />}

        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold tracking-tight">Question & Code Review</h2>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  analyticsService
                    .downloadStudentScorecardPdf(attempt.id)
                    .catch((err) =>
                      pushToast(err instanceof Error ? err.message : 'PDF download failed', 'error')
                    )
                }
              >
                <Download className="h-4 w-4" />
                Download PDF Scorecard
              </Button>
              <Link href={backRoundsHref}>
                <Button size="sm" variant="secondary">
                  <ArrowLeft className="h-4 w-4" />
                  {attempt.mockSessionId ? 'Back to Assessment Rounds' : 'Back to Rounds'}
                </Button>
              </Link>
              <Link href="/student/dashboard">
                <Button size="sm" variant="outline">
                  Back to Dashboard
                </Button>
              </Link>
            </div>
          </div>

          <div className="space-y-3">
            {reviews.map((rev, idx) => (
              <div
                key={rev.questionId}
                className="rounded-xl border border-zinc-200/90 p-4 dark:border-zinc-800"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {rev.evaluationStatus &&
                    rev.evaluationStatus !== EvaluationStatus.COMPLETED ? (
                      <Clock className="h-4 w-4 text-amber-500" />
                    ) : rev.isCorrect ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <XCircle className="h-4 w-4 text-rose-500" />
                    )}
                    <span className="text-sm font-semibold">
                      Q{idx + 1}: {rev.title}
                    </span>
                    {rev.section && <Badge tone="neutral">{rev.section}</Badge>}
                  </div>
                  {rev.evaluationStatus &&
                  rev.evaluationStatus !== EvaluationStatus.COMPLETED ? (
                    <Badge tone="warning">Pending Evaluation</Badge>
                  ) : (
                    <Badge
                      tone={
                        rev.marksAwarded > 0 ? 'success' : rev.marksAwarded < 0 ? 'danger' : 'neutral'
                      }
                    >
                      {rev.marksAwarded > 0 ? `+${rev.marksAwarded}` : rev.marksAwarded}
                    </Badge>
                  )}
                </div>

                <p className="text-sm text-zinc-600 dark:text-zinc-300">{rev.prompt}</p>
                {rev.subQuestionReviews && rev.subQuestionReviews.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {rev.subQuestionReviews.map((sq, sqIdx) => (
                      <div
                        key={sq.id}
                        className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-950/60"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-zinc-800 dark:text-zinc-200">
                            Sub-Q{sqIdx + 1}: {sq.prompt}
                          </span>
                          <Badge tone={sq.isCorrect ? 'success' : 'danger'} className="font-mono">
                            {sq.marksAwarded}/{sq.maxMarks}
                          </Badge>
                        </div>
                        <p className="mt-1 text-zinc-600 dark:text-zinc-400">
                          Your answer:{' '}
                          <span className="font-semibold">
                            {sq.studentAnswer ?? 'Not answered'}
                          </span>{' '}
                          · Correct:{' '}
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                            {sq.correctAnswer ?? '—'}
                          </span>
                        </p>
                      </div>
                    ))}
                  </div>
                )}
                {rev.submittedText !== undefined && (
                  <p className="mt-2 whitespace-pre-wrap rounded-lg bg-zinc-50 p-2.5 text-xs text-zinc-700 dark:bg-zinc-950 dark:text-zinc-300">
                    {rev.submittedText || '(no written response submitted)'}
                  </p>
                )}
                {rev.options && (
                  <div className="mt-2 grid gap-1 text-xs">
                    <p>
                      Your answer:{' '}
                      <span className="font-semibold">
                        {rev.selectedOptionIndex !== undefined
                          ? rev.options[rev.selectedOptionIndex]
                          : 'Not answered'}
                      </span>
                    </p>
                    <p className="text-emerald-600 dark:text-emerald-400">
                      Correct answer:{' '}
                      <span className="font-semibold">
                        {rev.correctOptionIndex !== undefined
                          ? rev.options[rev.correctOptionIndex]
                          : '—'}
                      </span>
                    </p>
                  </div>
                )}
                {rev.explanation && (
                  <p className="mt-2 rounded-lg bg-zinc-100 p-2.5 text-xs text-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-300">
                    {rev.explanation}
                  </p>
                )}
                {rev.complexityNotes && (
                  <p className="mt-2 rounded-lg bg-blue-50 p-2.5 text-xs text-blue-800 dark:bg-blue-950/50 dark:text-blue-200">
                    <span className="font-semibold">Complexity Notes: </span>
                    {rev.complexityNotes}
                  </p>
                )}
                {(rev.subType === QuestionSubType.CODING ||
                  rev.subType === QuestionSubType.DEBUGGING) && (
                  <div className="mt-3 space-y-2">
                    <p className="font-mono text-xs text-zinc-500">
                      Test Cases Passed: {rev.passedCases ?? 0} / {rev.totalCases ?? 0} · Language:{' '}
                      {rev.language ?? '—'}
                    </p>
                    {rev.subType === QuestionSubType.DEBUGGING &&
                      rev.originalBuggyCode &&
                      rev.submittedCode && (
                        <div>
                          <p className="mb-1 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                            Original Buggy Code vs Your Fix
                          </p>
                          <MonacoDiffViewer
                            original={rev.originalBuggyCode}
                            modified={rev.submittedCode}
                            language={rev.language}
                          />
                        </div>
                      )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>
      </div>
    </PortalShellLayout>
  );
}

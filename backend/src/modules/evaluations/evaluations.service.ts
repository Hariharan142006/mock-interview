import { EvaluationTask, Prisma, Question, Rubric, User } from '@prisma/client';
import { AttemptStatus, EvaluationStatus, EvaluationTaskDTO } from '@mock/types';
import { isValidObjectId, prisma } from '../../config/prisma';
import { AppError } from '../../utils/AppError';
import { toRubricDTO } from '../../utils/prisma-mappers';
import { syncMockSessionOutcome } from '../attempts/mock-session-score.helper';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

async function mapTasksToDTO(tasks: EvaluationTask[]): Promise<EvaluationTaskDTO[]> {
  if (tasks.length === 0) return [];

  const studentIds = Array.from(new Set(tasks.map((t) => t.studentId)));
  const questionIds = Array.from(new Set(tasks.map((t) => t.questionId)));
  const rubricIds = Array.from(new Set(tasks.map((t) => t.rubricId)));
  const evaluatorIds = Array.from(
    new Set(tasks.flatMap((t) => t.reviews.map((r) => r.evaluatorId)))
  );

  const [students, questions, rubrics, evaluators] = await Promise.all([
    prisma.user.findMany({
      where: { id: { in: studentIds } },
      select: { id: true, name: true, email: true },
    }),
    prisma.question.findMany({
      where: { id: { in: questionIds } },
      select: { id: true, title: true, prompt: true },
    }),
    prisma.rubric.findMany({
      where: { id: { in: rubricIds } },
    }),
    evaluatorIds.length > 0
      ? prisma.user.findMany({
          where: { id: { in: evaluatorIds } },
          select: { id: true, name: true },
        })
      : [],
  ]);

  const studentMap = new Map<string, Pick<User, 'id' | 'name' | 'email'>>(
    students.map((s) => [s.id, s])
  );
  const questionMap = new Map<string, Pick<Question, 'id' | 'title' | 'prompt'>>(
    questions.map((q) => [q.id, q])
  );
  const rubricMap = new Map<string, Rubric>(rubrics.map((r) => [r.id, r]));
  const evalNameMap = new Map(evaluators.map((e) => [e.id, e.name]));

  return tasks.map((task) => {
    const student = studentMap.get(task.studentId);
    const question = questionMap.get(task.questionId);
    const rubric = rubricMap.get(task.rubricId);

    return {
      id: task.id,
      attemptId: task.attemptId,
      studentId: task.studentId,
      studentName: student?.name,
      studentEmail: student?.email,
      batchId: task.batchId ?? undefined,
      questionId: task.questionId,
      promptTitle: question?.title ?? 'Prompt',
      promptText: question?.prompt ?? '',
      subType: task.subType as 'SPEAKING' | 'WRITING',
      audioAssetId: task.audioAssetId ?? undefined,
      writingText: task.writingText ?? undefined,
      wordCount: task.wordCount ?? undefined,
      rubric: rubric ? toRubricDTO(rubric) : undefined,
      doubleEvaluation: task.doubleEvaluation,
      assignedEvaluators: task.assignedEvaluators ?? [],
      reviews: (task.reviews ?? []).map((r) => ({
        evaluatorId: r.evaluatorId,
        evaluatorName: evalNameMap.get(r.evaluatorId),
        scoresByCriterion: (r.scoresByCriterion as Record<string, number>) ?? {},
        totalScore: r.totalScore,
        comment: r.comment ?? undefined,
        submittedAt: r.submittedAt.toISOString(),
      })),
      status: task.status as EvaluationStatus,
      finalAveragedScore: task.finalAveragedScore ?? undefined,
      maxScore: task.maxScore,
      createdAt: task.createdAt.toISOString(),
      updatedAt: task.updatedAt.toISOString(),
    };
  });
}

async function mapTaskToDTO(task: EvaluationTask): Promise<EvaluationTaskDTO> {
  const [dto] = await mapTasksToDTO([task]);
  return dto;
}

export const evaluationsService = {
  async listQueueForFaculty(
    facultyId: string,
    query: Record<string, unknown>
  ): Promise<EvaluationTaskDTO[]> {
    const batches = await prisma.batch.findMany({
      where: {
        OR: [{ facultyIds: { has: facultyId } }, { evaluatorIds: { has: facultyId } }],
      },
      select: { id: true },
    });
    const batchIds = batches.map((b) => b.id);

    const where: Prisma.EvaluationTaskWhereInput = {
      OR: [
        { assignedEvaluators: { has: facultyId } },
        ...(batchIds.length > 0 ? [{ batchId: { in: batchIds } }] : []),
      ],
    };
    if (typeof query.status === 'string' && query.status) {
      where.status = query.status;
    }
    if (typeof query.subType === 'string' && query.subType) {
      where.subType = query.subType;
    }

    const tasks = await prisma.evaluationTask.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return mapTasksToDTO(tasks);
  },

  async listTasksForAttempt(attemptId: string): Promise<EvaluationTaskDTO[]> {
    if (!isValidObjectId(attemptId)) return [];
    const tasks = await prisma.evaluationTask.findMany({
      where: { attemptId },
      orderBy: { createdAt: 'asc' },
    });
    return mapTasksToDTO(tasks);
  },

  async listTasksForAttemptIds(attemptIds: string[]): Promise<EvaluationTaskDTO[]> {
    const validIds = attemptIds.filter(isValidObjectId);
    if (validIds.length === 0) return [];
    const tasks = await prisma.evaluationTask.findMany({
      where: { attemptId: { in: validIds } },
      orderBy: { createdAt: 'desc' },
    });
    return mapTasksToDTO(tasks);
  },

  async submitReview(
    taskId: string,
    facultyId: string,
    input: { scoresByCriterion: Record<string, number>; comment?: string },
    options?: { skipFacultyAuthCheck?: boolean }
  ): Promise<EvaluationTaskDTO> {
    if (!isValidObjectId(taskId)) {
      throw new AppError('Evaluation task not found', 404, 'EVAL_TASK_NOT_FOUND');
    }
    const task = await prisma.evaluationTask.findUnique({ where: { id: taskId } });
    if (!task) throw new AppError('Evaluation task not found', 404, 'EVAL_TASK_NOT_FOUND');

    if (task.status === EvaluationStatus.COMPLETED) {
      throw new AppError('This evaluation task is already completed', 409, 'EVAL_ALREADY_COMPLETED');
    }

    if (task.reviews.some((r) => r.evaluatorId === facultyId)) {
      throw new AppError('You have already submitted a review for this task', 409, 'ALREADY_REVIEWED');
    }

    let authorized = Boolean(options?.skipFacultyAuthCheck) || task.assignedEvaluators.includes(facultyId);
    if (!authorized && task.batchId) {
      const batch = await prisma.batch.findUnique({ where: { id: task.batchId } });
      if (batch) {
        authorized =
          batch.evaluatorIds.includes(facultyId) || batch.facultyIds.includes(facultyId);
      }
    }
    if (!authorized) {
      throw new AppError('Not authorized as an evaluator for this task', 403, 'FORBIDDEN_EVALUATOR');
    }

    const rubric = await prisma.rubric.findUnique({ where: { id: task.rubricId } });
    if (!rubric) throw new AppError('Associated rubric not found', 404, 'RUBRIC_NOT_FOUND');

    let earnedSum = 0;
    let maxSum = 0;
    for (const c of rubric.criteria) {
      const given = input.scoresByCriterion[c.key] ?? 0;
      if (given < 0 || given > c.maxMarks) {
        throw new AppError(
          `Score for ${c.label} must be between 0 and ${c.maxMarks}`,
          400,
          'INVALID_CRITERION_SCORE'
        );
      }
      earnedSum += given;
      maxSum += c.maxMarks;
    }

    const scaledScore = maxSum > 0 ? round2((earnedSum / maxSum) * task.maxScore) : 0;

    const nextReviews: Prisma.EvaluationReviewCreateInput[] = [
      ...task.reviews.map((r) => ({
        evaluatorId: r.evaluatorId,
        scoresByCriterion: (r.scoresByCriterion ?? {}) as Prisma.InputJsonValue,
        totalScore: r.totalScore,
        comment: r.comment,
        submittedAt: r.submittedAt,
      })),
      {
        evaluatorId: facultyId,
        scoresByCriterion: input.scoresByCriterion as Prisma.InputJsonValue,
        totalScore: scaledScore,
        comment: input.comment,
        submittedAt: new Date(),
      },
    ];

    const requiredCount = task.doubleEvaluation ? 2 : 1;
    let finalAveragedScore = task.finalAveragedScore ?? undefined;
    let status = EvaluationStatus.IN_REVIEW;
    if (nextReviews.length >= requiredCount) {
      const avg = nextReviews.reduce((sum, r) => sum + r.totalScore, 0) / nextReviews.length;
      finalAveragedScore = round2(avg);
      status = EvaluationStatus.COMPLETED;
    }

    const updated = await prisma.evaluationTask.update({
      where: { id: taskId },
      data: {
        reviews: nextReviews,
        status,
        ...(finalAveragedScore !== undefined ? { finalAveragedScore } : {}),
      },
    });

    if (updated.status === EvaluationStatus.COMPLETED) {
      await this.syncAttemptWithCompletedEvaluations(updated.attemptId);
    }

    return mapTaskToDTO(updated);
  },

  async syncAttemptWithCompletedEvaluations(attemptId: string): Promise<void> {
    if (!isValidObjectId(attemptId)) return;
    const attempt = await prisma.roundAttempt.findUnique({ where: { id: attemptId } });
    if (!attempt) return;

    const allTasks = await prisma.evaluationTask.findMany({ where: { attemptId } });
    const completedManualScore = round2(
      allTasks
        .filter((t) => t.status === EvaluationStatus.COMPLETED)
        .reduce((sum, t) => sum + (t.finalAveragedScore ?? 0), 0)
    );

    const finalScore = round2((attempt.autoScore ?? 0) + completedManualScore);
    const nextBreakdown = [...attempt.sectionBreakdown];

    for (const subType of ['SPEAKING', 'WRITING'] as const) {
      const label = subType === 'SPEAKING' ? 'Speaking' : 'Writing';
      const matchingTasks = allTasks.filter((t) => t.subType === subType);
      if (matchingTasks.length === 0) continue;

      const allDone = matchingTasks.every((t) => t.status === EvaluationStatus.COMPLETED);
      const secScore = round2(
        matchingTasks.reduce((s, t) => s + (t.finalAveragedScore ?? 0), 0)
      );
      const secMax = round2(matchingTasks.reduce((s, t) => s + t.maxScore, 0));

      const idx = nextBreakdown.findIndex((b) => b.section === label);
      const entry = {
        section: label,
        totalQuestions: matchingTasks.length,
        correctCount: allDone ? matchingTasks.length : 0,
        wrongCount: 0,
        score: secScore,
        maxScore: secMax,
        accuracyPct: secMax > 0 && allDone ? round2((secScore / secMax) * 100) : 0,
      };
      if (idx >= 0) {
        nextBreakdown[idx] = entry;
      } else {
        nextBreakdown.push(entry);
      }
    }

    const allCompleted = allTasks.every((t) => t.status === EvaluationStatus.COMPLETED);

    await prisma.roundAttempt.update({
      where: { id: attemptId },
      data: {
        manualScore: completedManualScore,
        finalScore,
        ...(attempt.overriddenScore === null || attempt.overriddenScore === undefined
          ? { originalScore: finalScore }
          : {}),
        sectionBreakdown: nextBreakdown,
        ...(allCompleted ? { status: AttemptStatus.EVALUATED } : {}),
      },
    });

    if (attempt.mockSessionId) {
      await syncMockSessionOutcome(attempt.mockSessionId);
    }
  },

  async overrideAttemptScore(
    attemptId: string,
    facultyId: string,
    input: { overriddenScore: number; reason: string }
  ) {
    if (!isValidObjectId(attemptId)) {
      throw new AppError('Attempt not found', 404, 'ATTEMPT_NOT_FOUND');
    }
    const attempt = await prisma.roundAttempt.findUnique({ where: { id: attemptId } });
    if (!attempt) throw new AppError('Attempt not found', 404, 'ATTEMPT_NOT_FOUND');

    const originalScore =
      attempt.originalScore === null || attempt.originalScore === undefined
        ? attempt.finalScore
        : attempt.originalScore;
    const overriddenScore = round2(input.overriddenScore);

    const updated = await prisma.roundAttempt.update({
      where: { id: attemptId },
      data: {
        originalScore,
        overriddenScore,
        finalScore: overriddenScore,
        overrideBy: facultyId,
        overrideReason: input.reason,
        overriddenAt: new Date(),
      },
    });

    if (updated.mockSessionId) {
      await syncMockSessionOutcome(updated.mockSessionId);
    }

    return {
      attemptId: updated.id,
      originalScore: updated.originalScore,
      overriddenScore: updated.overriddenScore,
      finalScore: updated.finalScore,
      overrideReason: updated.overrideReason,
    };
  },

  async getPendingCountsByBatch() {
    const groups = await prisma.evaluationTask.groupBy({
      by: ['batchId'],
      where: {
        status: { in: [EvaluationStatus.PENDING, EvaluationStatus.IN_REVIEW] },
      },
      _count: { _all: true },
    });
    return groups.map((g) => ({
      _id: g.batchId,
      pendingCount: g._count._all,
    }));
  },
};

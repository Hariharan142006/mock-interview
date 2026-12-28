import { AssessmentProctoringPolicy, Prisma, Question, RoundAttempt } from '@prisma/client';
import {
  AttemptAnswerDTO,
  AttemptMetricsDTO,
  AttemptResultDTO,
  AttemptStatus,
  CodeExecutionResultDTO,
  CodeSubmissionDTO,
  DebugHintResponseDTO,
  DifficultyLevel,
  EvaluationStatus,
  ProgrammingLanguage,
  ProctoringPolicyDTO,
  QuestionReviewDTO,
  QuestionSubType,
  RoundAttemptDTO,
  RoundType,
  SanitizedQuestionDTO,
  SectionScoreBreakdown,
} from '@mock/types';
import { computeCodeSimHash, computeSimHashSimilarityPct } from '@mock/utils';
import { isValidObjectId, prisma } from '../../config/prisma';
import { withDbLock } from '../../utils/dbLock';
import { aiRound5Service } from '../../services/ai-round5.service';
import {
  compilerService,
  RawExecutionResponse,
} from '../../services/compiler.service';
import { AppError } from '../../utils/AppError';
import {
  toAISessionLogDTO,
  toProctoringPolicyDTO,
} from '../../utils/prisma-mappers';
import { aiCodingService } from '../ai-coding/ai-coding.service';
import { configsService } from '../configs/configs.service';
import { evaluationsService } from '../evaluations/evaluations.service';
import { syncMockSessionOutcome } from './mock-session-score.helper';

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function sanitizeQuestion(q: Question): SanitizedQuestionDTO {
  return {
    id: q.id,
    roundType: q.roundType as RoundType,
    subType: q.subType as QuestionSubType,
    title: q.title,
    prompt: q.prompt,
    difficulty: q.difficulty as DifficultyLevel,
    topics: q.topics ?? [],
    marks: q.marks,
    negativeMarks: q.negativeMarks,
    section: q.section ?? undefined,
    options: q.options ?? undefined,
    passage: q.passage ?? undefined,
    audioAssetId: q.audioAssetId ?? undefined,
    imageAssetId: q.imageAssetId ?? undefined,
    subQuestions: (q.subQuestions ?? []).map((sq) => ({
      id: sq.id,
      prompt: sq.prompt,
      questionKind: sq.questionKind as 'MCQ' | 'TRUE_FALSE' | 'FILL_BLANK',
      options: sq.options ?? undefined,
      marks: sq.marks,
    })),
    maxPlays: q.maxPlays ?? undefined,
    prepSeconds: q.prepSeconds ?? undefined,
    durationSeconds: q.durationSeconds ?? undefined,
    wordLimitMin: q.wordLimitMin ?? undefined,
    wordLimitMax: q.wordLimitMax ?? undefined,
    constraints: q.constraints ?? undefined,
    starterCodeByLang:
      (q.starterCodeByLang as Record<string, string> | null) ?? undefined,
    sampleCases: (q.sampleCases ?? []).map((c) => ({
      input: c.input,
      expectedOutput: c.expectedOutput,
    })),
    timeLimitMs: q.timeLimitMs ?? undefined,
    memoryLimitMb: q.memoryLimitMb ?? undefined,
    language: q.language ?? undefined,
    buggyCode: q.buggyCode ?? undefined,
    hintsCount: q.hints?.length ?? 0,
    specText: q.specText ?? undefined,
  };
}

function mapAttemptAnswersToDTO(answers: RoundAttempt['answers']): AttemptAnswerDTO[] {
  return (answers ?? []).map((a) => ({
    questionId: a.questionId,
    selectedOptionIndex: a.selectedOptionIndex ?? undefined,
    textAnswer: a.textAnswer ?? undefined,
    subAnswers: (a.subAnswers as Record<string, string> | null) ?? undefined,
    audioAssetId: a.audioAssetId ?? undefined,
    audioPlayCount: a.audioPlayCount ?? 0,
    markedForReview: a.markedForReview ?? false,
    timeSpentSec: a.timeSpentSec ?? 0,
    visited: a.visited ?? false,
  }));
}

function mapCodeSubmissionsToDTO(
  subs: RoundAttempt['codeSubmissions']
): CodeSubmissionDTO[] {
  return (subs ?? []).map((s) => ({
    questionId: s.questionId,
    language: s.language,
    code: s.code,
    passedCount: s.passedCount,
    totalCount: s.totalCount,
    runCount: s.runCount,
    scoreAwarded: s.scoreAwarded,
    simHash: s.simHash ?? undefined,
    plagiarismFlagged: s.plagiarismFlagged ?? false,
    plagiarismSimilarityPct: s.plagiarismSimilarityPct ?? undefined,
    lastSubmittedAt: s.lastSubmittedAt?.toISOString(),
  }));
}

function roundTo2(val: number): number {
  return Math.round(val * 100) / 100;
}

function resolveEffectiveProctoringPolicy(
  roundType: RoundType,
  roundDefault: ProctoringPolicyDTO | RoundAttempt['proctoringPolicy'],
  assignmentProctoring?: AssessmentProctoringPolicy | null
): RoundAttempt['proctoringPolicy'] {
  if (!assignmentProctoring) {
    return {
      roundType,
      enabled: roundDefault.enabled ?? true,
      fullscreenRequired: roundDefault.fullscreenRequired,
      tabSwitchLimit: roundDefault.tabSwitchLimit,
      blockCopyPaste: roundDefault.blockCopyPaste,
      webcamSnapshotIntervalSec: roundDefault.webcamSnapshotIntervalSec,
      multiFaceDetection: roundDefault.multiFaceDetection,
      autoSubmitOnViolation: roundDefault.autoSubmitOnViolation,
      maxViolations: roundDefault.maxViolations,
    };
  }
  if (!assignmentProctoring.enabled) {
    return {
      roundType,
      enabled: false,
      fullscreenRequired: false,
      tabSwitchLimit: 0,
      blockCopyPaste: false,
      webcamSnapshotIntervalSec: assignmentProctoring.webcamSnapshotIntervalSec ?? 30,
      multiFaceDetection: false,
      autoSubmitOnViolation: false,
      maxViolations: 999,
    };
  }
  return {
    roundType,
    enabled: true,
    fullscreenRequired: assignmentProctoring.fullscreenRequired,
    tabSwitchLimit: assignmentProctoring.tabSwitchLimit,
    blockCopyPaste: assignmentProctoring.blockCopyPaste,
    webcamSnapshotIntervalSec: assignmentProctoring.webcamSnapshotIntervalSec,
    multiFaceDetection: assignmentProctoring.multiFaceDetection,
    autoSubmitOnViolation: assignmentProctoring.autoSubmitOnViolation,
    maxViolations: assignmentProctoring.maxViolations,
  };
}

export const attemptsService = {
  async toAttemptDTO(attempt: RoundAttempt): Promise<RoundAttemptDTO> {
    const questions =
      attempt.questionIds.length > 0
        ? await prisma.question.findMany({ where: { id: { in: attempt.questionIds } } })
        : [];
    const questionMap = new Map(questions.map((q) => [q.id, q]));
    const orderedQuestions = attempt.questionIds
      .map((id) => questionMap.get(id))
      .filter((q): q is Question => Boolean(q))
      .map(sanitizeQuestion);

    return {
      id: attempt.id,
      mockSessionId: attempt.mockSessionId ?? undefined,
      assignmentId: attempt.assignmentId ?? undefined,
      studentId: attempt.studentId,
      batchId: attempt.batchId ?? undefined,
      roundType: attempt.roundType as RoundType,
      attemptNumber: attempt.attemptNumber,
      status: attempt.status as AttemptStatus,
      startedAt: attempt.startedAt.toISOString(),
      expiresAt: attempt.expiresAt.toISOString(),
      serverNow: new Date().toISOString(),
      submittedAt: attempt.submittedAt?.toISOString(),
      questions: orderedQuestions,
      answers: mapAttemptAnswersToDTO(attempt.answers),
      proctoringPolicy: toProctoringPolicyDTO(attempt.proctoringPolicy),
      autoScore: attempt.autoScore,
      manualScore: attempt.manualScore ?? undefined,
      finalScore: attempt.finalScore,
      originalScore: attempt.originalScore ?? undefined,
      overriddenScore: attempt.overriddenScore ?? undefined,
      overrideReason: attempt.overrideReason ?? undefined,
      maxPossibleScore: attempt.maxPossibleScore,
      sectionBreakdown: (attempt.sectionBreakdown ?? []).map((b) => ({
        section: b.section,
        totalQuestions: b.totalQuestions,
        correctCount: b.correctCount,
        wrongCount: b.wrongCount,
        score: b.score,
        maxScore: b.maxScore,
        accuracyPct: b.accuracyPct,
      })),
      metrics: (attempt.metrics as AttemptMetricsDTO | null) ?? undefined,
      codeSubmissions: mapCodeSubmissionsToDTO(attempt.codeSubmissions),
      hintsUsed: (attempt.hintsUsed ?? []).map((h) => ({
        questionId: h.questionId,
        hintIndex: h.hintIndex,
        hintText: h.hintText,
        penalty: h.penalty,
      })),
    };
  },

  async startOrResume(
    studentId: string,
    input: {
      assignmentId?: string;
      mockAssignmentId?: string;
      mockSessionId?: string;
      roundType?: RoundType;
    }
  ): Promise<RoundAttemptDTO> {
    if (!isValidObjectId(studentId)) {
      throw new AppError('Student not found', 404, 'USER_NOT_FOUND');
    }
    const student = await prisma.user.findUnique({
      where: { id: studentId },
      select: { orgId: true, departmentId: true, batchId: true },
    });
    if (!student) throw new AppError('Student not found', 404, 'USER_NOT_FOUND');

    let resolvedRoundType = input.roundType;
    let attemptLimit = 99;
    let pinnedQuestionIds: string[] = [];
    let assignmentProctoring: AssessmentProctoringPolicy | null | undefined;

    if (input.assignmentId) {
      if (!isValidObjectId(input.assignmentId)) {
        throw new AppError('Test assignment not found', 404, 'ASSIGNMENT_NOT_FOUND');
      }
      const assignment = await prisma.testAssignment.findUnique({
        where: { id: input.assignmentId },
      });
      if (!assignment) {
        throw new AppError('Test assignment not found', 404, 'ASSIGNMENT_NOT_FOUND');
      }
      if (!student.batchId || student.batchId !== assignment.batchId) {
        throw new AppError('Assignment does not belong to your batch', 403, 'BATCH_FORBIDDEN');
      }

      const now = Date.now();
      if (now < assignment.startWindow.getTime()) {
        throw new AppError('This test window has not started yet', 403, 'WINDOW_NOT_STARTED');
      }
      if (now > assignment.endWindow.getTime()) {
        throw new AppError('This test window has already closed', 403, 'WINDOW_CLOSED');
      }

      resolvedRoundType = (assignment.roundType as RoundType | null) ?? resolvedRoundType;
      attemptLimit = assignment.attemptLimit;
      assignmentProctoring = assignment.proctoring;
      if (resolvedRoundType && assignment.roundQuestionMap) {
        const mapped = (assignment.roundQuestionMap as Record<string, string[]>)[
          String(resolvedRoundType)
        ];
        if (Array.isArray(mapped) && mapped.length > 0) {
          pinnedQuestionIds = mapped;
        }
      }
    } else if (input.mockAssignmentId && resolvedRoundType && isValidObjectId(input.mockAssignmentId)) {
      const mockAsg = await prisma.testAssignment.findUnique({
        where: { id: input.mockAssignmentId },
      });
      assignmentProctoring = mockAsg?.proctoring;
      const mapped = (mockAsg?.roundQuestionMap as Record<string, string[]> | null)?.[
        String(resolvedRoundType)
      ];
      if (Array.isArray(mapped) && mapped.length > 0) {
        pinnedQuestionIds = mapped;
      }
    }

    if (!resolvedRoundType) {
      throw new AppError('Round type is required', 400, 'ROUND_REQUIRED');
    }

    const roundConfigs = await configsService.listRoundConfigs();
    const roundConfig = roundConfigs.find((c) => c.roundType === resolvedRoundType);
    if (!roundConfig || !roundConfig.enabled) {
      throw new AppError(`Round ${resolvedRoundType} is currently disabled`, 400, 'ROUND_DISABLED');
    }

    const effectiveProctoring = resolveEffectiveProctoringPolicy(
      resolvedRoundType,
      roundConfig.proctoring,
      assignmentProctoring
    );

    const startLockKey = `START:${studentId}:${resolvedRoundType}:${input.assignmentId ?? 'NONE'}:${input.mockSessionId ?? 'NONE'}`;

    return withDbLock(startLockKey, async () => {
      const scopeWhere: Prisma.RoundAttemptWhereInput = input.assignmentId
        ? { assignmentId: input.assignmentId }
        : input.mockSessionId
        ? { mockSessionId: input.mockSessionId }
        : {
            AND: [
              { OR: [{ assignmentId: null }, { assignmentId: { isSet: false } }] },
              { OR: [{ mockSessionId: null }, { mockSessionId: { isSet: false } }] },
            ],
          };

      const existingActive = await prisma.roundAttempt.findFirst({
        where: {
          studentId,
          roundType: resolvedRoundType,
          ...scopeWhere,
          status: AttemptStatus.IN_PROGRESS,
        },
      });

      if (existingActive) {
        if (existingActive.expiresAt.getTime() > Date.now()) {
          if (assignmentProctoring !== undefined) {
            const synced = await prisma.roundAttempt.update({
              where: { id: existingActive.id },
              data: { proctoringPolicy: effectiveProctoring },
            });
            return this.toAttemptDTO(synced);
          }
          return this.toAttemptDTO(existingActive);
        }
        await this.finalizeAttempt(existingActive, AttemptStatus.AUTO_SUBMITTED);
      }

      const priorCount = await prisma.roundAttempt.count({
        where: {
          studentId,
          roundType: resolvedRoundType,
          ...(input.assignmentId ? { assignmentId: input.assignmentId } : {}),
        },
      });

      if (input.assignmentId && priorCount >= attemptLimit) {
        throw new AppError(
          'Maximum attempts reached for this assignment',
          403,
          'ATTEMPT_LIMIT_REACHED'
        );
      }

      const subTypeWhere: Prisma.QuestionWhereInput =
        resolvedRoundType === RoundType.APTITUDE
          ? { subType: QuestionSubType.APTITUDE }
          : resolvedRoundType === RoundType.TECHNICAL
          ? { subType: { in: [QuestionSubType.MCQ, QuestionSubType.CODING] } }
          : resolvedRoundType === RoundType.DEBUGGING
          ? { subType: QuestionSubType.DEBUGGING }
          : resolvedRoundType === RoundType.AI_CODING
          ? { subType: QuestionSubType.AI_CODING }
          : {};

      const scopeAndFilters: Prisma.QuestionWhereInput[] = [
        {
          OR: [
            { orgId: null },
            { orgId: { isSet: false } },
            ...(student.orgId ? [{ orgId: student.orgId }] : []),
          ],
        },
        {
          OR: [
            { departmentId: null },
            { departmentId: { isSet: false } },
            ...(student.departmentId ? [{ departmentId: student.departmentId }] : []),
          ],
        },
        {
          OR: [
            { batchId: null },
            { batchId: { isSet: false } },
            ...(student.batchId ? [{ batchId: student.batchId }] : []),
          ],
        },
      ];

      let selected: Question[] = [];
      const validPinnedIds = pinnedQuestionIds.filter(isValidObjectId);
      if (validPinnedIds.length > 0) {
        const pinnedDocs = await prisma.question.findMany({
          where: {
            id: { in: validPinnedIds },
            roundType: resolvedRoundType,
            isActive: true,
          },
        });
        const pinnedMap = new Map(pinnedDocs.map((d) => [d.id, d]));
        selected = validPinnedIds
          .map((qid) => pinnedMap.get(qid))
          .filter((d): d is Question => Boolean(d));
      }

      if (selected.length === 0) {
        const pool = await prisma.question.findMany({
          where: {
            roundType: resolvedRoundType,
            isLatest: true,
            isActive: true,
            ...subTypeWhere,
            AND: scopeAndFilters,
          },
        });

        if (pool.length === 0) {
          throw new AppError(
            `No active questions configured for Round ${resolvedRoundType}`,
            400,
            'NO_QUESTIONS_AVAILABLE'
          );
        }

        selected = shuffleArray(pool).slice(0, roundConfig.questionCount);
      }

      const maxPossibleScore = roundTo2(
        selected.reduce((sum, q) => {
          if (q.subQuestions && q.subQuestions.length > 0) {
            return sum + q.subQuestions.reduce((s, sq) => s + (sq.marks || 1), 0);
          }
          return sum + (q.marks || 1);
        }, 0)
      );

      const initialAnswers = selected.map((q) => ({
        questionId: q.id,
        audioPlayCount: 0,
        markedForReview: false,
        timeSpentSec: 0,
        visited: false,
      }));

      const now = new Date();
      const expiresAt = new Date(now.getTime() + roundConfig.durationSeconds * 1000);

      const attempt = await prisma.roundAttempt.create({
        data: {
          assignmentId: input.assignmentId ?? undefined,
          mockSessionId: input.mockSessionId ?? undefined,
          studentId,
          batchId: student.batchId ?? undefined,
          roundType: resolvedRoundType,
          attemptNumber: priorCount + 1,
          status: AttemptStatus.IN_PROGRESS,
          startedAt: now,
          expiresAt,
          questionIds: selected.map((q) => q.id),
          answers: initialAnswers,
          proctoringPolicy: effectiveProctoring,
          maxPossibleScore,
        },
      });

      return this.toAttemptDTO(attempt);
    });
  },

  async getAttempt(attemptId: string, studentId: string): Promise<RoundAttemptDTO> {
    if (!isValidObjectId(attemptId)) {
      throw new AppError('Attempt not found', 404, 'ATTEMPT_NOT_FOUND');
    }
    let attempt = await prisma.roundAttempt.findUnique({ where: { id: attemptId } });
    if (!attempt) throw new AppError('Attempt not found', 404, 'ATTEMPT_NOT_FOUND');
    if (attempt.studentId !== studentId) {
      throw new AppError('Access denied to this attempt', 403, 'FORBIDDEN');
    }

    if (
      attempt.status === AttemptStatus.IN_PROGRESS &&
      attempt.expiresAt.getTime() <= Date.now()
    ) {
      attempt = await this.finalizeAttempt(attempt, AttemptStatus.AUTO_SUBMITTED);
    } else if (
      attempt.status === AttemptStatus.IN_PROGRESS &&
      (attempt.assignmentId || attempt.mockSessionId)
    ) {
      let resolvedAssignmentId = attempt.assignmentId;
      if (!resolvedAssignmentId && attempt.mockSessionId) {
        const ms = await prisma.mockSession.findUnique({
          where: { id: attempt.mockSessionId },
          select: { assignmentId: true },
        });
        resolvedAssignmentId = ms?.assignmentId ?? null;
      }
      if (resolvedAssignmentId) {
        const asg = await prisma.testAssignment.findUnique({
          where: { id: resolvedAssignmentId },
          select: { proctoring: true },
        });
        if (asg?.proctoring) {
          const syncedPolicy = resolveEffectiveProctoringPolicy(
            attempt.roundType as RoundType,
            attempt.proctoringPolicy,
            asg.proctoring
          );
          attempt = await prisma.roundAttempt.update({
            where: { id: attempt.id },
            data: { proctoringPolicy: syncedPolicy },
          });
        }
      }
    }

    return this.toAttemptDTO(attempt);
  },

  async autosave(
    attemptId: string,
    studentId: string,
    incomingAnswers: AttemptAnswerDTO[]
  ): Promise<{ savedAt: string; serverNow: string }> {
    if (!isValidObjectId(attemptId)) {
      throw new AppError('Attempt not found', 404, 'ATTEMPT_NOT_FOUND');
    }

    return withDbLock(`ATTEMPT:${attemptId}`, async () => {
      const attempt = await prisma.roundAttempt.findUnique({ where: { id: attemptId } });
      if (!attempt) throw new AppError('Attempt not found', 404, 'ATTEMPT_NOT_FOUND');
      if (attempt.studentId !== studentId) {
        throw new AppError('Access denied to this attempt', 403, 'FORBIDDEN');
      }
      if (attempt.status !== AttemptStatus.IN_PROGRESS) {
        throw new AppError('Attempt is already submitted', 409, 'ALREADY_SUBMITTED');
      }

      const graceDeadline = attempt.expiresAt.getTime() + 5000;
      if (Date.now() > graceDeadline) {
        await this.finalizeAttemptInternal(attempt, AttemptStatus.AUTO_SUBMITTED);
        throw new AppError('Attempt time expired and was auto-submitted', 409, 'ATTEMPT_EXPIRED');
      }

      const attemptQIdSet = new Set(attempt.questionIds);
      const attemptDurationSec = Math.max(
        60,
        Math.round((attempt.expiresAt.getTime() - attempt.startedAt.getTime()) / 1000)
      );

      for (const a of incomingAnswers) {
        if (!attemptQIdSet.has(a.questionId)) {
          throw new AppError(
            `Question ${a.questionId} does not belong to this attempt`,
            400,
            'INVALID_QUESTION_ID'
          );
        }
        if (
          !Number.isFinite(a.timeSpentSec) ||
          a.timeSpentSec < 0 ||
          a.timeSpentSec > attemptDurationSec + 120
        ) {
          throw new AppError(
            `Invalid timeSpentSec (${a.timeSpentSec}) for question ${a.questionId}`,
            400,
            'INVALID_TIME_SPENT'
          );
        }
      }

      const optionCheckedIds = incomingAnswers
        .filter((a) => a.selectedOptionIndex !== undefined && a.selectedOptionIndex !== null)
        .map((a) => a.questionId);
      if (optionCheckedIds.length > 0) {
        const qs = await prisma.question.findMany({
          where: { id: { in: optionCheckedIds } },
          select: { id: true, options: true },
        });
        const qMap = new Map(qs.map((q) => [q.id, q]));
        for (const a of incomingAnswers) {
          if (a.selectedOptionIndex !== undefined && a.selectedOptionIndex !== null) {
            const qDoc = qMap.get(a.questionId);
            const optCount = qDoc?.options?.length ?? 0;
            if (a.selectedOptionIndex < 0 || a.selectedOptionIndex >= optCount) {
              throw new AppError(
                `Selected option index ${a.selectedOptionIndex} is out of bounds`,
                400,
                'INVALID_OPTION_INDEX'
              );
            }
          }
        }
      }

      const incomingMap = new Map(incomingAnswers.map((a) => [a.questionId, a]));
      const nextAnswers = attempt.answers.map((existing) => {
        const update = incomingMap.get(existing.questionId);
        if (!update) return existing;
        const existingSub =
          (existing.subAnswers as Record<string, string> | null) ?? undefined;
        const mergedSub =
          update.subAnswers !== undefined
            ? ({ ...(existingSub ?? {}), ...update.subAnswers } as Prisma.InputJsonValue)
            : existingSub
            ? (existingSub as Prisma.InputJsonValue)
            : undefined;
        return {
          questionId: existing.questionId,
          selectedOptionIndex:
            update.selectedOptionIndex === null
              ? null
              : update.selectedOptionIndex !== undefined
              ? update.selectedOptionIndex
              : existing.selectedOptionIndex,
          textAnswer: update.textAnswer !== undefined ? update.textAnswer : existing.textAnswer,
          subAnswers: mergedSub,
          audioAssetId:
            update.audioAssetId !== undefined
              ? update.audioAssetId
              : existing.audioAssetId,
          audioPlayCount: existing.audioPlayCount ?? 0,
          markedForReview:
            update.markedForReview !== undefined
              ? update.markedForReview
              : existing.markedForReview,
          timeSpentSec: Math.max(existing.timeSpentSec, update.timeSpentSec ?? 0),
          visited: existing.visited || Boolean(update.visited),
        };
      });

      await prisma.roundAttempt.update({
        where: { id: attemptId },
        data: { answers: nextAnswers },
      });

      const nowIso = new Date().toISOString();
      return { savedAt: nowIso, serverNow: nowIso };
    });
  },

  async recordAudioPlay(
    attemptId: string,
    studentId: string,
    questionId: string
  ): Promise<{ playCount: number; maxPlays: number }> {
    if (!isValidObjectId(attemptId) || !isValidObjectId(questionId)) {
      throw new AppError('Attempt or Question not found', 404, 'ATTEMPT_NOT_FOUND');
    }
    const attempt = await prisma.roundAttempt.findUnique({ where: { id: attemptId } });
    if (!attempt) throw new AppError('Attempt not found', 404, 'ATTEMPT_NOT_FOUND');
    if (attempt.studentId !== studentId) {
      throw new AppError('Access denied to this attempt', 403, 'FORBIDDEN');
    }
    if (attempt.status !== AttemptStatus.IN_PROGRESS) {
      throw new AppError('Attempt is already closed', 409, 'ATTEMPT_CLOSED');
    }

    const question = await prisma.question.findUnique({ where: { id: questionId } });
    if (!question) throw new AppError('Question not found', 404, 'QUESTION_NOT_FOUND');

    const roundConfigs = await configsService.listRoundConfigs();
    const roundConfig = roundConfigs.find((c) => c.roundType === attempt.roundType);
    const maxPlays = question.maxPlays ?? roundConfig?.maxAudioPlays ?? 2;

    const existingIdx = attempt.answers.findIndex((a) => a.questionId === questionId);
    const currentPlays =
      existingIdx >= 0 ? attempt.answers[existingIdx].audioPlayCount ?? 0 : 0;

    if (currentPlays >= maxPlays) {
      throw new AppError(
        `Maximum audio play limit (${maxPlays}) reached`,
        403,
        'PLAY_LIMIT_REACHED'
      );
    }

    const nextCount = currentPlays + 1;
    const nextAnswers = [...attempt.answers];
    if (existingIdx >= 0) {
      nextAnswers[existingIdx] = {
        ...nextAnswers[existingIdx],
        audioPlayCount: nextCount,
        visited: true,
      };
    } else {
      nextAnswers.push({
        questionId,
        selectedOptionIndex: null,
        textAnswer: null,
        subAnswers: null,
        audioAssetId: null,
        audioPlayCount: nextCount,
        markedForReview: false,
        timeSpentSec: 0,
        visited: true,
      });
    }

    await prisma.roundAttempt.update({
      where: { id: attemptId },
      data: { answers: nextAnswers },
    });

    return { playCount: nextCount, maxPlays };
  },

  async finalizeAttempt(
    attemptInput: RoundAttempt,
    targetStatus: AttemptStatus = AttemptStatus.EVALUATED,
    options?: { rejectIfAlreadyFinalized?: boolean }
  ): Promise<RoundAttempt> {
    if (attemptInput.status !== AttemptStatus.IN_PROGRESS) {
      if (options?.rejectIfAlreadyFinalized) {
        throw new AppError('Attempt is already submitted', 409, 'ALREADY_SUBMITTED');
      }
      return attemptInput;
    }

    return withDbLock(`ATTEMPT:${attemptInput.id}`, async () => {
      return this.finalizeAttemptInternal(attemptInput, targetStatus, options);
    });
  },

  async finalizeAttemptInternal(
    attemptInput: RoundAttempt,
    targetStatus: AttemptStatus = AttemptStatus.EVALUATED,
    options?: { rejectIfAlreadyFinalized?: boolean }
  ): Promise<RoundAttempt> {
    const claimed = await prisma.roundAttempt.updateMany({
      where: { id: attemptInput.id, status: AttemptStatus.IN_PROGRESS },
      data: { status: AttemptStatus.SUBMITTED },
    });
    if (claimed.count === 0) {
      if (options?.rejectIfAlreadyFinalized) {
        throw new AppError('Attempt is already submitted', 409, 'ALREADY_SUBMITTED');
      }
      const existing = await prisma.roundAttempt.findUnique({ where: { id: attemptInput.id } });
      return existing ?? attemptInput;
    }

    const attempt =
      (await prisma.roundAttempt.findUnique({ where: { id: attemptInput.id } })) ?? attemptInput;

    const roundConfigs = await configsService.listRoundConfigs();
    const roundConfig = roundConfigs.find((c) => c.roundType === attempt.roundType);
    const applyNegative = Boolean(roundConfig?.negativeMarking);

    const questions =
      attempt.questionIds.length > 0
        ? await prisma.question.findMany({ where: { id: { in: attempt.questionIds } } })
        : [];
    const questionMap = new Map(questions.map((q) => [q.id, q]));
    const answerMap = new Map(attempt.answers.map((a) => [a.questionId, a]));

    let totalScore = 0;
    let attemptedCount = 0;
    let correctCount = 0;
    let wrongCount = 0;
    let totalTimeSpent = 0;

    const sectionStats = new Map<
      string,
      { total: number; correct: number; wrong: number; score: number; maxScore: number }
    >();

    for (const qId of attempt.questionIds) {
      const q = questionMap.get(qId);
      if (!q) continue;

      const ans = answerMap.get(q.id);
      const sectionKey =
        q.subType === QuestionSubType.CODING
          ? 'Coding'
          : q.subType === QuestionSubType.DEBUGGING
          ? 'Debugging'
          : q.subType === QuestionSubType.LISTENING
          ? 'Listening'
          : q.subType === QuestionSubType.READING
          ? 'Reading'
          : q.subType === QuestionSubType.SPEAKING
          ? 'Speaking'
          : q.subType === QuestionSubType.WRITING
          ? 'Writing'
          : q.section || q.topics?.[0] || 'General';

      const subQs = q.subQuestions ?? [];
      const isLR =
        q.subType === QuestionSubType.LISTENING || q.subType === QuestionSubType.READING;
      const effectiveMaxScore =
        isLR && subQs.length > 0
          ? subQs.reduce((s, sq) => s + (sq.marks || 1), 0)
          : q.marks || 1;

      const sec = sectionStats.get(sectionKey) ?? {
        total: 0,
        correct: 0,
        wrong: 0,
        score: 0,
        maxScore: 0,
      };
      sec.total += 1;
      sec.maxScore += effectiveMaxScore;
      totalTimeSpent += ans?.timeSpentSec ?? 0;

      const isCodeQuestion =
        q.subType === QuestionSubType.CODING ||
        q.subType === QuestionSubType.DEBUGGING ||
        q.subType === QuestionSubType.AI_CODING;

      if (isLR) {
        const subAnswers = (ans?.subAnswers as Record<string, string> | null) ?? {};
        let earned = 0;
        let allSubCorrect = subQs.length > 0;
        let anySubAnswered = false;
        for (const sq of subQs) {
          const given = (subAnswers[sq.id] ?? '').trim().toLowerCase();
          const expected = (sq.correctAnswer ?? '').trim().toLowerCase();
          if (given.length > 0) {
            anySubAnswered = true;
            if (given === expected) {
              earned += sq.marks || 1;
            } else {
              allSubCorrect = false;
            }
          } else {
            allSubCorrect = false;
          }
        }
        if (anySubAnswered) attemptedCount += 1;
        if (allSubCorrect) {
          correctCount += 1;
          sec.correct += 1;
        } else if (anySubAnswered && earned === 0) {
          wrongCount += 1;
          sec.wrong += 1;
        }
        sec.score += earned;
        totalScore += earned;
      } else if (q.subType === QuestionSubType.SPEAKING || q.subType === QuestionSubType.WRITING) {
        if (ans?.audioAssetId || (ans?.textAnswer && ans.textAnswer.trim().length > 0)) {
          attemptedCount += 1;
        }
      } else if (isCodeQuestion) {
        const sub = (attempt.codeSubmissions ?? []).find((c) => c.questionId === q.id);
        if (sub) {
          attemptedCount += 1;
          const awarded = sub.scoreAwarded ?? 0;
          sec.score += awarded;
          totalScore += awarded;
          if (sub.totalCount > 0 && sub.passedCount === sub.totalCount) {
            correctCount += 1;
            sec.correct += 1;
          } else if (sub.passedCount === 0) {
            wrongCount += 1;
            sec.wrong += 1;
          }
        }
      } else if (ans?.selectedOptionIndex !== undefined && ans.selectedOptionIndex !== null) {
        attemptedCount += 1;
        if (ans.selectedOptionIndex === q.correctOptionIndex) {
          correctCount += 1;
          sec.correct += 1;
          sec.score += q.marks || 1;
          totalScore += q.marks || 1;
        } else {
          wrongCount += 1;
          sec.wrong += 1;
          const penalty = applyNegative ? q.negativeMarks || 0 : 0;
          sec.score -= penalty;
          totalScore -= penalty;
        }
      }

      sectionStats.set(sectionKey, sec);
    }

    const totalQuestions = attempt.questionIds.length;
    const accuracyPct =
      attemptedCount > 0 ? roundTo2((correctCount / attemptedCount) * 100) : 0;
    const avgTimePerQuestionSec =
      totalQuestions > 0 ? roundTo2(totalTimeSpent / totalQuestions) : 0;

    const sectionBreakdown: SectionScoreBreakdown[] = Array.from(sectionStats.entries()).map(
      ([section, s]) => ({
        section,
        totalQuestions: s.total,
        correctCount: s.correct,
        wrongCount: s.wrong,
        score: roundTo2(s.score),
        maxScore: roundTo2(s.maxScore),
        accuracyPct:
          s.correct + s.wrong > 0
            ? roundTo2((s.correct / (s.correct + s.wrong)) * 100)
            : 0,
      })
    );

    let autoScore = roundTo2(totalScore);
    let finalScore = roundTo2(totalScore);
    let originalScore = finalScore;

    if (attempt.roundType === RoundType.AI_CODING && questions[0]) {
      const q = questions[0];
      const sub = (attempt.codeSubmissions ?? []).find((c) => c.questionId === q.id);
      const passedRatio =
        sub && sub.totalCount > 0 ? sub.passedCount / sub.totalCount : 0;
      const outcomeScore = roundTo2(passedRatio * 100);

      const session = await aiCodingService.ensureOrCreateSession(
        attempt.id,
        attempt.studentId,
        q.id
      );
      const sessionDTO = toAISessionLogDTO(session);
      const collabMetrics = aiRound5Service.evaluateCollaboration({
        events: sessionDTO.events,
        passedRatio,
        hasDeliberateTrap: Boolean(q.hasDeliberateTrap),
      });

      await prisma.aISessionLog.update({
        where: { id: session.id },
        data: {
          outcomeScore,
          collabScore: collabMetrics.finalCollabScore,
          collaborationMetrics: collabMetrics as unknown as Prisma.InputJsonValue,
        },
      });

      const combinedPct = 0.6 * outcomeScore + 0.4 * collabMetrics.finalCollabScore;
      const combinedScore = roundTo2((combinedPct / 100) * (attempt.maxPossibleScore || 100));
      autoScore = combinedScore;
      finalScore = combinedScore;
      originalScore = combinedScore;

      sectionBreakdown.splice(
        0,
        sectionBreakdown.length,
        {
          section: 'Outcome (Test Cases)',
          totalQuestions: 1,
          correctCount: passedRatio === 1 ? 1 : 0,
          wrongCount: passedRatio === 0 ? 1 : 0,
          score: outcomeScore,
          maxScore: 100,
          accuracyPct: outcomeScore,
        },
        {
          section: 'AI Collaboration',
          totalQuestions: 1,
          correctCount: collabMetrics.finalCollabScore >= 60 ? 1 : 0,
          wrongCount: 0,
          score: collabMetrics.finalCollabScore,
          maxScore: 100,
          accuracyPct: collabMetrics.finalCollabScore,
        }
      );
    }

    const manualItems = questions.filter(
      (q) => q.subType === QuestionSubType.SPEAKING || q.subType === QuestionSubType.WRITING
    );
    let hasPendingEval = false;

    if (manualItems.length > 0) {
      await configsService.listRubrics();
      const [speakingRubricActive, writingRubricActive, batch, assignment] = await Promise.all([
        prisma.rubric.findFirst({ where: { subType: 'SPEAKING', isActive: true } }),
        prisma.rubric.findFirst({ where: { subType: 'WRITING', isActive: true } }),
        attempt.batchId ? prisma.batch.findUnique({ where: { id: attempt.batchId } }) : null,
        attempt.assignmentId
          ? prisma.testAssignment.findUnique({ where: { id: attempt.assignmentId } })
          : null,
      ]);

      const speakingRubric =
        speakingRubricActive ??
        (await prisma.rubric.findFirst({ where: { subType: 'SPEAKING' } }));
      const writingRubric =
        writingRubricActive ??
        (await prisma.rubric.findFirst({ where: { subType: 'WRITING' } }));

      const doubleEvaluation = Boolean(
        assignment?.doubleEvaluation ?? batch?.doubleEvaluation ?? false
      );
      const assignedEvaluators = batch?.evaluatorIds?.length
        ? batch.evaluatorIds
        : batch?.facultyIds ?? [];

      for (const q of manualItems) {
        const ans = answerMap.get(q.id);
        const isSpeaking = q.subType === QuestionSubType.SPEAKING;
        const rubric = isSpeaking ? speakingRubric : writingRubric;
        if (!rubric) {
          hasPendingEval = true;
          continue;
        }

        const writingText = !isSpeaking ? ans?.textAnswer ?? '' : undefined;
        const wordCount =
          writingText !== undefined
            ? writingText.trim().split(/\s+/).filter(Boolean).length
            : undefined;

        await prisma.evaluationTask.create({
          data: {
            attemptId: attempt.id,
            studentId: attempt.studentId,
            batchId: attempt.batchId ?? undefined,
            questionId: q.id,
            subType: isSpeaking ? 'SPEAKING' : 'WRITING',
            audioAssetId: isSpeaking ? ans?.audioAssetId ?? undefined : undefined,
            writingText,
            wordCount,
            rubricId: rubric.id,
            doubleEvaluation,
            assignedEvaluators,
            maxScore: q.marks || 25,
            status: EvaluationStatus.PENDING,
          },
        });
        hasPendingEval = true;
      }
    }

    let batchPercentile: number | undefined;
    if (attempt.batchId) {
      const peerScores = await prisma.roundAttempt.findMany({
        where: {
          id: { not: attempt.id },
          batchId: attempt.batchId,
          roundType: attempt.roundType,
          status: { in: [AttemptStatus.EVALUATED, AttemptStatus.AUTO_SUBMITTED] },
        },
        select: { finalScore: true },
      });

      const allScores = [...peerScores.map((p) => p.finalScore), finalScore];
      const lteCount = allScores.filter((s) => s <= finalScore).length;
      batchPercentile = roundTo2((lteCount / allScores.length) * 100);
    }

    const updated = await prisma.roundAttempt.update({
      where: { id: attempt.id },
      data: {
        autoScore,
        finalScore,
        originalScore,
        status: hasPendingEval ? AttemptStatus.PENDING_EVAL : targetStatus,
        submittedAt: new Date(),
        sectionBreakdown,
        metrics: {
          totalQuestions,
          attemptedCount,
          correctCount,
          wrongCount,
          accuracyPct,
          avgTimePerQuestionSec,
          batchPercentile,
        } as Prisma.InputJsonValue,
      },
    });

    if (updated.mockSessionId) {
      await syncMockSessionOutcome(updated.mockSessionId);
    }

    return updated;
  },

  async submitAttempt(attemptId: string, studentId: string): Promise<RoundAttemptDTO> {
    if (!isValidObjectId(attemptId)) {
      throw new AppError('Attempt not found', 404, 'ATTEMPT_NOT_FOUND');
    }
    const attempt = await prisma.roundAttempt.findUnique({ where: { id: attemptId } });
    if (!attempt) throw new AppError('Attempt not found', 404, 'ATTEMPT_NOT_FOUND');
    if (attempt.studentId !== studentId) {
      throw new AppError('Access denied to this attempt', 403, 'FORBIDDEN');
    }

    const finalized = await this.finalizeAttempt(attempt, AttemptStatus.EVALUATED, {
      rejectIfAlreadyFinalized: true,
    });
    return this.toAttemptDTO(finalized);
  },

  async runCode(
    attemptId: string,
    studentId: string,
    input: { questionId: string; language: ProgrammingLanguage; code: string; customInput?: string }
  ): Promise<CodeExecutionResultDTO> {
    if (!isValidObjectId(attemptId) || !isValidObjectId(input.questionId)) {
      throw new AppError('Attempt or Question not found', 404, 'ATTEMPT_NOT_FOUND');
    }
    const attempt = await prisma.roundAttempt.findUnique({ where: { id: attemptId } });
    if (!attempt) throw new AppError('Attempt not found', 404, 'ATTEMPT_NOT_FOUND');
    if (attempt.studentId !== studentId) {
      throw new AppError('Access denied to this attempt', 403, 'FORBIDDEN');
    }
    if (attempt.status !== AttemptStatus.IN_PROGRESS || attempt.expiresAt.getTime() <= Date.now()) {
      throw new AppError('Attempt is no longer active', 409, 'ATTEMPT_CLOSED');
    }

    const question = await prisma.question.findUnique({ where: { id: input.questionId } });
    if (!question) throw new AppError('Question not found', 404, 'QUESTION_NOT_FOUND');

    const isCustomInput = typeof input.customInput === 'string';
    const sampleCases = isCustomInput
      ? [{ input: input.customInput ?? '', expectedOutput: '', isHidden: false }]
      : (question.sampleCases ?? []).map((c) => ({
          input: c.input,
          expectedOutput: c.expectedOutput,
          isHidden: false,
        }));

    const casesToRun =
      sampleCases.length > 0
        ? sampleCases
        : [{ input: '', expectedOutput: '', isHidden: false }];

    const execResult = await compilerService.execute({
      language: input.language,
      code: input.code,
      cases: casesToRun,
      timeLimitMs: question.timeLimitMs ?? 2000,
      memoryLimitMb: question.memoryLimitMb ?? 256,
      maxMarks: question.marks || 10,
    });
    if (isCustomInput || sampleCases.length === 0) {
      execResult.isCustomInput = true;
    }

    const nextSubs = [...(attempt.codeSubmissions ?? [])];
    const existingIdx = nextSubs.findIndex((s) => s.questionId === input.questionId);
    if (existingIdx >= 0) {
      nextSubs[existingIdx] = {
        ...nextSubs[existingIdx],
        runCount: (nextSubs[existingIdx].runCount ?? 0) + 1,
        code: input.code,
        language: input.language,
      };
    } else {
      nextSubs.push({
        questionId: input.questionId,
        language: input.language,
        code: input.code,
        passedCount: 0,
        totalCount: sampleCases.length,
        runCount: 1,
        scoreAwarded: 0,
        simHash: null,
        plagiarismFlagged: false,
        plagiarismSimilarityPct: null,
        lastSubmittedAt: null,
      });
    }

    await prisma.roundAttempt.update({
      where: { id: attemptId },
      data: { codeSubmissions: nextSubs },
    });

    if (attempt.roundType === RoundType.AI_CODING) {
      await aiCodingService.appendEvent({
        attemptId,
        studentId,
        questionId: input.questionId,
        type: 'RUN',
        content: execResult.compileError
          ? 'Sample Run Compile Error'
          : `Sample Run: ${execResult.passedCount}/${execResult.totalCount} passed`,
        codeSnapshot: input.code,
        language: input.language,
        passedCount: execResult.passedCount,
        totalCount: execResult.totalCount,
      });
    }

    return execResult;
  },

  async getBrowserTestInputs(
    _attemptId: string,
    _studentId: string,
    _questionId: string
  ): Promise<{
    timeLimitMs: number;
    memoryLimitMb: number;
    maxMarks: number;
    cases: Array<{ caseIndex: number; input: string; isHidden: boolean }>;
  }> {
    throw new AppError(
      'Client-side access to hidden test inputs is disabled; submit via server compiler.',
      403,
      'CLIENT_GRADING_DISABLED'
    );
  },

  async finalizeCodeSubmission(
    attempt: Prisma.RoundAttemptGetPayload<Record<string, never>>,
    studentId: string,
    input: { questionId: string; language: ProgrammingLanguage; code: string },
    execResult: CodeExecutionResultDTO
  ): Promise<CodeExecutionResultDTO> {
    const hintPenalty = (attempt.hintsUsed ?? [])
      .filter((h) => h.questionId === input.questionId)
      .reduce((sum, h) => sum + (h.penalty || 0), 0);
    const adjustedScore = Math.max(0, roundTo2(execResult.scoreAwarded - hintPenalty));
    execResult.scoreAwarded = adjustedScore;

    const simHash = computeCodeSimHash(input.code);
    let maxSimilarity = 0;
    if (attempt.batchId) {
      const peerAttempts = await prisma.roundAttempt.findMany({
        where: {
          id: { not: attempt.id },
          studentId: { not: attempt.studentId },
          batchId: attempt.batchId,
          codeSubmissions: { some: { questionId: input.questionId } },
        },
        select: { codeSubmissions: true },
      });

      for (const peer of peerAttempts) {
        const peerSub = (peer.codeSubmissions ?? []).find(
          (c) => c.questionId === input.questionId && c.simHash
        );
        if (peerSub?.simHash) {
          const sim = computeSimHashSimilarityPct(simHash, peerSub.simHash);
          if (sim > maxSimilarity) maxSimilarity = sim;
        }
      }
    }
    const plagiarismFlagged = maxSimilarity >= 85;
    execResult.plagiarismFlagged = plagiarismFlagged;
    execResult.plagiarismSimilarityPct = maxSimilarity;

    const nextSubs = [...(attempt.codeSubmissions ?? [])];
    const existingIdx = nextSubs.findIndex((s) => s.questionId === input.questionId);
    const prevRuns = existingIdx >= 0 ? nextSubs[existingIdx].runCount : 0;
    const submissionRecord = {
      questionId: input.questionId,
      language: input.language,
      code: input.code,
      passedCount: execResult.passedCount,
      totalCount: execResult.totalCount,
      runCount: prevRuns + 1,
      scoreAwarded: adjustedScore,
      simHash,
      plagiarismFlagged,
      plagiarismSimilarityPct: maxSimilarity,
      lastSubmittedAt: new Date(),
    };

    if (existingIdx >= 0) {
      nextSubs[existingIdx] = submissionRecord;
    } else {
      nextSubs.push(submissionRecord);
    }

    await prisma.roundAttempt.update({
      where: { id: attempt.id },
      data: { codeSubmissions: nextSubs },
    });

    if (attempt.roundType === RoundType.AI_CODING) {
      await aiCodingService.appendEvent({
        attemptId: attempt.id,
        studentId,
        questionId: input.questionId,
        type: 'RUN',
        content: execResult.compileError
          ? 'Submission Compile Error'
          : `Full Submission: ${execResult.passedCount}/${execResult.totalCount} passed`,
        codeSnapshot: input.code,
        language: input.language,
        passedCount: execResult.passedCount,
        totalCount: execResult.totalCount,
      });
    }

    return execResult;
  },

  async submitBrowserEvaluatedCode(
    _attemptId: string,
    _studentId: string,
    _input: {
      questionId: string;
      language: ProgrammingLanguage;
      code: string;
      execution: RawExecutionResponse;
    }
  ): Promise<CodeExecutionResultDTO> {
    throw new AppError(
      'Client-side grading submissions are disabled; submit code through the server sandbox.',
      403,
      'CLIENT_GRADING_DISABLED'
    );
  },

  async submitCode(
    attemptId: string,
    studentId: string,
    input: { questionId: string; language: ProgrammingLanguage; code: string }
  ): Promise<CodeExecutionResultDTO> {
    if (!isValidObjectId(attemptId) || !isValidObjectId(input.questionId)) {
      throw new AppError('Attempt or Question not found', 404, 'ATTEMPT_NOT_FOUND');
    }
    const attempt = await prisma.roundAttempt.findUnique({ where: { id: attemptId } });
    if (!attempt) throw new AppError('Attempt not found', 404, 'ATTEMPT_NOT_FOUND');
    if (attempt.studentId !== studentId) {
      throw new AppError('Access denied to this attempt', 403, 'FORBIDDEN');
    }
    if (attempt.status !== AttemptStatus.IN_PROGRESS || attempt.expiresAt.getTime() <= Date.now()) {
      throw new AppError('Attempt is no longer active', 409, 'ATTEMPT_CLOSED');
    }

    const question = await prisma.question.findUnique({ where: { id: input.questionId } });
    if (!question) throw new AppError('Question not found', 404, 'QUESTION_NOT_FOUND');

    const allCases = [
      ...(question.sampleCases ?? []).map((c) => ({
        input: c.input,
        expectedOutput: c.expectedOutput,
        isHidden: false,
      })),
      ...(question.hiddenCases ?? []).map((c) => ({
        input: c.input,
        expectedOutput: c.expectedOutput,
        isHidden: true,
      })),
    ];

    const execResult = await compilerService.execute({
      language: input.language,
      code: input.code,
      cases: allCases,
      timeLimitMs: question.timeLimitMs ?? 2000,
      memoryLimitMb: question.memoryLimitMb ?? 256,
      maxMarks: question.marks || 10,
    });

    return this.finalizeCodeSubmission(attempt, studentId, input, execResult);
  },

  async unlockDebugHint(
    attemptId: string,
    studentId: string,
    questionId: string
  ): Promise<DebugHintResponseDTO> {
    if (!isValidObjectId(attemptId) || !isValidObjectId(questionId)) {
      throw new AppError('Attempt or Question not found', 404, 'ATTEMPT_NOT_FOUND');
    }
    const attempt = await prisma.roundAttempt.findUnique({ where: { id: attemptId } });
    if (!attempt) throw new AppError('Attempt not found', 404, 'ATTEMPT_NOT_FOUND');
    if (attempt.studentId !== studentId) {
      throw new AppError('Access denied to this attempt', 403, 'FORBIDDEN');
    }
    if (attempt.status !== AttemptStatus.IN_PROGRESS) {
      throw new AppError('Attempt is already closed', 409, 'ATTEMPT_CLOSED');
    }

    const question = await prisma.question.findUnique({ where: { id: questionId } });
    if (!question) throw new AppError('Question not found', 404, 'QUESTION_NOT_FOUND');

    const hints = question.hints ?? [];
    const usedForQ = (attempt.hintsUsed ?? []).filter((h) => h.questionId === questionId);
    const nextIndex = usedForQ.length;

    if (nextIndex >= hints.length) {
      throw new AppError('No more hints remaining for this question', 400, 'NO_MORE_HINTS');
    }

    const nextHint = hints[nextIndex];
    const nextHintsUsed = [
      ...(attempt.hintsUsed ?? []),
      {
        questionId,
        hintIndex: nextIndex,
        hintText: nextHint.text,
        penalty: nextHint.penalty,
      },
    ];

    await prisma.roundAttempt.update({
      where: { id: attemptId },
      data: { hintsUsed: nextHintsUsed },
    });

    const totalPenaltySoFar = [...usedForQ, nextHint].reduce((s, h) => s + (h.penalty || 0), 0);

    return {
      hintIndex: nextIndex,
      hintText: nextHint.text,
      penalty: nextHint.penalty,
      totalPenaltySoFar,
      remainingHints: hints.length - (nextIndex + 1),
    };
  },

  async getResult(
    attemptId: string,
    requesterId: string,
    isFacultyOrAdmin = false
  ): Promise<AttemptResultDTO> {
    if (!isValidObjectId(attemptId)) {
      throw new AppError('Attempt not found', 404, 'ATTEMPT_NOT_FOUND');
    }
    const attempt = await prisma.roundAttempt.findUnique({ where: { id: attemptId } });
    if (!attempt) throw new AppError('Attempt not found', 404, 'ATTEMPT_NOT_FOUND');
    if (!isFacultyOrAdmin && attempt.studentId !== requesterId) {
      throw new AppError('Access denied to this result', 403, 'FORBIDDEN');
    }

    if (attempt.status === AttemptStatus.IN_PROGRESS) {
      throw new AppError('Result is available only after submission', 400, 'ATTEMPT_IN_PROGRESS');
    }

    const roundConfigs = await configsService.listRoundConfigs();
    const roundConfig = roundConfigs.find((c) => c.roundType === attempt.roundType);
    const applyNegative = Boolean(roundConfig?.negativeMarking);

    const questions =
      attempt.questionIds.length > 0
        ? await prisma.question.findMany({ where: { id: { in: attempt.questionIds } } })
        : [];
    const questionMap = new Map(questions.map((q) => [q.id, q]));
    const answerMap = new Map(attempt.answers.map((a) => [a.questionId, a]));

    const evaluationTasks =
      attempt.roundType === RoundType.COMMUNICATION
        ? await evaluationsService.listTasksForAttempt(attempt.id)
        : undefined;
    const evalTaskByQId = new Map(
      (evaluationTasks ?? []).map((t) => [t.questionId, t])
    );

    const reviews: QuestionReviewDTO[] = attempt.questionIds
      .map((id) => questionMap.get(id))
      .filter((q): q is Question => Boolean(q))
      .map((q) => {
        const ans = answerMap.get(q.id);
        const isCodeQuestion =
          q.subType === QuestionSubType.CODING ||
          q.subType === QuestionSubType.DEBUGGING ||
          q.subType === QuestionSubType.AI_CODING;

        if (isCodeQuestion) {
          const sub = (attempt.codeSubmissions ?? []).find((c) => c.questionId === q.id);
          return {
            questionId: q.id,
            title: q.title,
            prompt: q.prompt,
            section: q.subType === QuestionSubType.DEBUGGING ? 'Debugging' : 'Coding',
            isCorrect: Boolean(sub && sub.totalCount > 0 && sub.passedCount === sub.totalCount),
            marksAwarded: sub?.scoreAwarded ?? 0,
            explanation: q.explanation ?? undefined,
            timeSpentSec: ans?.timeSpentSec ?? 0,
            subType: q.subType as QuestionSubType,
            submittedCode: sub?.code,
            originalBuggyCode: q.buggyCode ?? undefined,
            language: sub?.language ?? q.language ?? undefined,
            passedCases: sub?.passedCount ?? 0,
            totalCases: sub?.totalCount ?? 0,
            complexityNotes: q.complexityNotes ?? undefined,
          };
        }

        if (q.subType === QuestionSubType.LISTENING || q.subType === QuestionSubType.READING) {
          const subQs = q.subQuestions ?? [];
          const subAnswers = (ans?.subAnswers as Record<string, string> | null) ?? {};
          let earned = 0;
          let allSubCorrect = subQs.length > 0;
          const subQuestionReviews = subQs.map((sq) => {
            const rawStudent = (subAnswers[sq.id] ?? '').trim();
            const rawExpected = (sq.correctAnswer ?? '').trim();
            const isSubCorrect =
              rawStudent.length > 0 &&
              rawStudent.toLowerCase() === rawExpected.toLowerCase();
            const maxMarks = sq.marks || 1;
            const subAwarded = isSubCorrect ? maxMarks : 0;
            if (isSubCorrect) {
              earned += subAwarded;
            } else {
              allSubCorrect = false;
            }
            return {
              id: sq.id,
              prompt: sq.prompt,
              questionKind: sq.questionKind as 'MCQ' | 'TRUE_FALSE' | 'FILL_BLANK',
              studentAnswer: rawStudent || undefined,
              correctAnswer: rawExpected || undefined,
              isCorrect: isSubCorrect,
              marksAwarded: roundTo2(subAwarded),
              maxMarks,
            };
          });

          return {
            questionId: q.id,
            title: q.title,
            prompt: q.prompt,
            section: q.subType === QuestionSubType.LISTENING ? 'Listening' : 'Reading',
            isCorrect: allSubCorrect,
            marksAwarded: roundTo2(earned),
            explanation: q.explanation ?? undefined,
            timeSpentSec: ans?.timeSpentSec ?? 0,
            subType: q.subType as QuestionSubType,
            subQuestionReviews,
          };
        }

        if (q.subType === QuestionSubType.SPEAKING || q.subType === QuestionSubType.WRITING) {
          const task = evalTaskByQId.get(q.id);
          const isCompleted = task?.status === EvaluationStatus.COMPLETED;
          const marksAwarded = isCompleted ? roundTo2(task?.finalAveragedScore ?? 0) : 0;
          return {
            questionId: q.id,
            title: q.title,
            prompt: q.prompt,
            section: q.subType === QuestionSubType.SPEAKING ? 'Speaking' : 'Writing',
            isCorrect: Boolean(isCompleted && marksAwarded > 0),
            marksAwarded,
            explanation: q.explanation ?? undefined,
            timeSpentSec: ans?.timeSpentSec ?? 0,
            subType: q.subType as QuestionSubType,
            evaluationStatus: task?.status ?? EvaluationStatus.PENDING,
            submittedText: task?.writingText ?? ans?.textAnswer ?? undefined,
            audioAssetId: task?.audioAssetId ?? ans?.audioAssetId ?? undefined,
          };
        }

        const selected = ans?.selectedOptionIndex ?? undefined;
        const isCorrect =
          selected !== undefined && selected !== null && selected === q.correctOptionIndex;
        const marksAwarded =
          selected === undefined || selected === null
            ? 0
            : isCorrect
            ? q.marks || 1
            : applyNegative
            ? -(q.negativeMarks || 0)
            : 0;

        return {
          questionId: q.id,
          title: q.title,
          prompt: q.prompt,
          section: q.section || q.topics?.[0],
          options: q.options ?? undefined,
          selectedOptionIndex: selected,
          correctOptionIndex: q.correctOptionIndex ?? undefined,
          isCorrect,
          marksAwarded: roundTo2(marksAwarded),
          explanation: q.explanation ?? undefined,
          timeSpentSec: ans?.timeSpentSec ?? 0,
          subType: q.subType as QuestionSubType,
        };
      });

    const aiSessionDoc =
      attempt.roundType === RoundType.AI_CODING
        ? await prisma.aISessionLog.findUnique({ where: { attemptId: attempt.id } })
        : null;

    return {
      attempt: await this.toAttemptDTO(attempt),
      reviews,
      ...(evaluationTasks ? { evaluationTasks } : {}),
      ...(aiSessionDoc ? { aiSessionLog: toAISessionLogDTO(aiSessionDoc) } : {}),
    };
  },

  async listStudentHistory(studentId: string) {
    if (!isValidObjectId(studentId)) return [];
    const docs = await prisma.roundAttempt.findMany({
      where: { studentId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    return docs.map((d) => ({
      id: d.id,
      assignmentId: d.assignmentId ?? undefined,
      roundType: d.roundType as RoundType,
      attemptNumber: d.attemptNumber,
      status: d.status as AttemptStatus,
      startedAt: d.startedAt.toISOString(),
      submittedAt: d.submittedAt?.toISOString(),
      finalScore: d.finalScore,
      maxPossibleScore: d.maxPossibleScore,
      sectionBreakdown: d.sectionBreakdown,
      metrics: d.metrics ?? undefined,
    }));
  },

  async sweepExpiredAttempts(): Promise<number> {
    const graceCutoff = new Date(Date.now() - 5000);
    const BATCH_SIZE = 100;
    const MAX_BATCHES = 50;
    const CONCURRENCY = 10;
    let totalFinalized = 0;

    for (let batchIdx = 0; batchIdx < MAX_BATCHES; batchIdx++) {
      const expired = await prisma.roundAttempt.findMany({
        where: {
          status: AttemptStatus.IN_PROGRESS,
          expiresAt: { lte: graceCutoff },
        },
        take: BATCH_SIZE,
      });

      if (expired.length === 0) break;

      for (let i = 0; i < expired.length; i += CONCURRENCY) {
        const chunk = expired.slice(i, i + CONCURRENCY);
        const settled = await Promise.allSettled(
          chunk.map(async (attempt) => {
            const res = await this.finalizeAttempt(attempt, AttemptStatus.AUTO_SUBMITTED);
            return res.submittedAt ? 1 : 0;
          })
        );
        for (const r of settled) {
          if (r.status === 'fulfilled') totalFinalized += r.value;
        }
      }

      if (expired.length < BATCH_SIZE) break;
    }

    return totalFinalized;
  },
};

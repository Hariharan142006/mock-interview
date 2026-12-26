import { MockSession, RoundAttempt } from '@prisma/client';
import {
  AssignmentMode,
  AttemptStatus,
  GDSessionStatus,
  MockSessionDTO,
  RoundType,
} from '@mock/types';
import { isValidObjectId, prisma } from '../../config/prisma';
import { AppError } from '../../utils/AppError';
import { configsService } from '../configs/configs.service';
import { attemptsService } from './attempts.service';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

async function resolveStudentGdScore(studentId: string): Promise<{
  sessionId: string;
  title: string;
  score: number;
  maxScore: number;
  pct: number;
} | null> {
  const gdSessions = await prisma.gDSession.findMany({
    where: {
      participantIds: { has: studentId },
      status: GDSessionStatus.COMPLETED,
    },
    orderBy: { updatedAt: 'desc' },
    take: 5,
  });

  for (const gd of gdSessions) {
    const evalsForStudent = gd.facultyEvaluations.filter((e) => e.studentId === studentId);
    if (evalsForStudent.length === 0) continue;
    const rubric = gd.rubricId
      ? await prisma.rubric.findUnique({ where: { id: gd.rubricId } })
      : await prisma.rubric.findFirst({ where: { subType: 'GD', isActive: true } });
    const rubricMax = rubric
      ? rubric.criteria.reduce((sum, c) => sum + c.maxMarks, 0)
      : 0;
    const maxScore = rubricMax > 0 ? rubricMax : 30;
    const avgScore = round2(
      evalsForStudent.reduce((sum, e) => sum + e.totalScore, 0) / evalsForStudent.length
    );
    const pct = maxScore > 0 ? round2(Math.min(100, (avgScore / maxScore) * 100)) : 0;
    return {
      sessionId: gd.id,
      title: gd.title,
      score: avgScore,
      maxScore,
      pct,
    };
  }
  return null;
}

async function computeSessionWeightsAndScore(params: {
  session: MockSession;
  attempts: RoundAttempt[];
}): Promise<{
  gdScoreSummary: MockSessionDTO['gdScoreSummary'];
  includedWeight: number;
  totalConfiguredWeight: number;
  isProvisional: boolean;
  finalWeightedScore: number;
}> {
  const { session, attempts } = params;
  const fullMockCfg = await configsService.getFullMockConfig();

  let configuredRounds: RoundType[] = session.roundOrder as RoundType[];
  if (session.assignmentId) {
    const asg = await prisma.testAssignment.findUnique({
      where: { id: session.assignmentId },
      select: { mode: true, rounds: true },
    });
    if (asg?.mode === AssignmentMode.MULTI_ROUND && asg.rounds.length > 0) {
      configuredRounds = asg.rounds as RoundType[];
    } else {
      configuredRounds = fullMockCfg.roundOrder as RoundType[];
    }
  } else {
    configuredRounds = fullMockCfg.roundOrder as RoundType[];
  }

  const totalConfiguredWeight = configuredRounds.reduce(
    (sum, rt) => sum + (fullMockCfg.weights[String(rt)] ?? 0),
    0
  );

  const gdConfigured = configuredRounds.includes(RoundType.GROUP_DISCUSSION);
  const gdScoreSummary = gdConfigured
    ? (await resolveStudentGdScore(session.studentId)) ?? undefined
    : undefined;

  let weightedSum = 0;
  let includedWeight = 0;
  let hasPendingEval = false;

  for (const att of attempts) {
    if (att.status === AttemptStatus.IN_PROGRESS) continue;
    const weight = fullMockCfg.weights[String(att.roundType)] ?? 0;
    if (att.status === AttemptStatus.PENDING_EVAL) {
      hasPendingEval = true;
    }
    const pct = att.maxPossibleScore > 0 ? (att.finalScore / att.maxPossibleScore) * 100 : 0;
    weightedSum += (pct * weight) / 100;
    includedWeight += weight;
  }

  if (gdScoreSummary) {
    const gdWeight = fullMockCfg.weights[String(RoundType.GROUP_DISCUSSION)] ?? 0;
    weightedSum += (gdScoreSummary.pct * gdWeight) / 100;
    includedWeight += gdWeight;
  }

  const denominator =
    totalConfiguredWeight > 0 ? totalConfiguredWeight : includedWeight;
  const finalWeightedScore =
    denominator > 0 ? round2((weightedSum / denominator) * 100) : 0;
  const isProvisional =
    hasPendingEval ||
    (totalConfiguredWeight > 0 && includedWeight < totalConfiguredWeight);

  return {
    gdScoreSummary,
    includedWeight: round2(includedWeight),
    totalConfiguredWeight: round2(totalConfiguredWeight),
    isProvisional,
    finalWeightedScore,
  };
}

async function hasAvailableQuestionsForRound(
  roundType: RoundType,
  studentId: string,
  assignmentId?: string | null
): Promise<boolean> {
  if (assignmentId && isValidObjectId(assignmentId)) {
    const asg = await prisma.testAssignment.findUnique({
      where: { id: assignmentId },
      select: { roundQuestionMap: true },
    });
    const mapped = (asg?.roundQuestionMap as Record<string, string[]> | null)?.[
      String(roundType)
    ];
    if (Array.isArray(mapped) && mapped.length > 0) {
      const pinnedCount = await prisma.question.count({
        where: { id: { in: mapped.filter(isValidObjectId) }, roundType, isActive: true },
      });
      if (pinnedCount > 0) return true;
    }
  }

  const student = await prisma.user.findUnique({
    where: { id: studentId },
    select: { orgId: true, departmentId: true, batchId: true },
  });

  const count = await prisma.question.count({
    where: {
      roundType,
      isLatest: true,
      isActive: true,
      AND: [
        {
          OR: [
            { orgId: null },
            { orgId: { isSet: false } },
            ...(student?.orgId ? [{ orgId: student.orgId }] : []),
          ],
        },
        {
          OR: [
            { departmentId: null },
            { departmentId: { isSet: false } },
            ...(student?.departmentId ? [{ departmentId: student.departmentId }] : []),
          ],
        },
        {
          OR: [
            { batchId: null },
            { batchId: { isSet: false } },
            ...(student?.batchId ? [{ batchId: student.batchId }] : []),
          ],
        },
      ],
    },
  });
  return count > 0;
}

export const mockSessionService = {
  async toDTO(session: MockSession): Promise<MockSessionDTO> {
    const attempts =
      session.roundAttemptIds.length > 0
        ? await prisma.roundAttempt.findMany({
            where: { id: { in: session.roundAttemptIds } },
          })
        : [];
    const attemptByRound = new Map(attempts.map((a) => [a.roundType, a]));
    const weightMeta = await computeSessionWeightsAndScore({ session, attempts });

    return {
      id: session.id,
      studentId: session.studentId,
      assignmentId: session.assignmentId ?? undefined,
      roundOrder: session.roundOrder as RoundType[],
      currentRoundIndex: session.currentRoundIndex,
      status: session.status as MockSessionDTO['status'],
      breakEndsAt: session.breakEndsAt?.toISOString(),
      roundAttemptIds: session.roundAttemptIds,
      roundSummaries: (session.roundOrder as RoundType[]).map((rt) => {
        const att = attemptByRound.get(rt);
        const pct =
          att && att.maxPossibleScore > 0
            ? round2((att.finalScore / att.maxPossibleScore) * 100)
            : undefined;
        return {
          roundType: rt,
          attemptId: att?.id,
          status: att?.status as MockSessionDTO['roundSummaries'][number]['status'],
          score: att?.finalScore,
          maxScore: att?.maxPossibleScore,
          pct,
        };
      }),
      gdScoreSummary: weightMeta.gdScoreSummary,
      includedWeight: weightMeta.includedWeight,
      totalConfiguredWeight: weightMeta.totalConfiguredWeight,
      isProvisional: weightMeta.isProvisional,
      finalWeightedScore: session.finalWeightedScore ?? undefined,
      readinessRating: session.readinessRating ?? undefined,
      startedAt: session.startedAt.toISOString(),
      completedAt: session.completedAt?.toISOString(),
    };
  },

  async start(studentId: string, assignmentId?: string): Promise<MockSessionDTO> {
    const [fullMockCfg, roundConfigs] = await Promise.all([
      configsService.getFullMockConfig(),
      configsService.listRoundConfigs(),
    ]);

    const enabledSet = new Set(roundConfigs.filter((c) => c.enabled).map((c) => c.roundType));
    let requestedOrder = fullMockCfg.roundOrder;

    if (assignmentId) {
      if (!isValidObjectId(assignmentId)) {
        throw new AppError('Assessment not found', 404, 'ASSIGNMENT_NOT_FOUND');
      }
      const [student, assignment] = await Promise.all([
        prisma.user.findUnique({ where: { id: studentId }, select: { batchId: true } }),
        prisma.testAssignment.findUnique({ where: { id: assignmentId } }),
      ]);
      if (!student) throw new AppError('Student not found', 404, 'USER_NOT_FOUND');
      if (!assignment) throw new AppError('Assessment not found', 404, 'ASSIGNMENT_NOT_FOUND');
      if (!student.batchId || student.batchId !== assignment.batchId) {
        throw new AppError('Assessment does not belong to your batch', 403, 'BATCH_FORBIDDEN');
      }

      const now = Date.now();
      if (now < assignment.startWindow.getTime()) {
        throw new AppError(
          'This assessment window has not started yet',
          403,
          'WINDOW_NOT_STARTED'
        );
      }
      if (now > assignment.endWindow.getTime()) {
        throw new AppError('This assessment window has already closed', 403, 'WINDOW_CLOSED');
      }

      const existingActive = await prisma.mockSession.findFirst({
        where: {
          studentId,
          assignmentId,
          status: { not: 'COMPLETED' },
        },
      });
      if (existingActive) {
        return this.toDTO(existingActive);
      }

      const priorSessions = await prisma.mockSession.count({
        where: { studentId, assignmentId },
      });
      if (priorSessions >= assignment.attemptLimit) {
        throw new AppError(
          'Maximum attempts reached for this assessment',
          403,
          'ATTEMPT_LIMIT_REACHED'
        );
      }

      if (assignment.rounds && assignment.rounds.length > 0) {
        requestedOrder = assignment.rounds as RoundType[];
      }
    }

    const activeOrder = requestedOrder.filter(
      (r) => enabledSet.has(r) && r !== RoundType.GROUP_DISCUSSION
    );
    if (activeOrder.length === 0) {
      throw new AppError(
        'No enabled automated rounds in this assessment configuration',
        400,
        'NO_ROUNDS_ENABLED'
      );
    }

    let initialIdx = 0;
    for (let i = 0; i < activeOrder.length; i++) {
      if (await hasAvailableQuestionsForRound(activeOrder[i], studentId, assignmentId)) {
        initialIdx = i;
        break;
      }
    }

    let session = await prisma.mockSession.create({
      data: {
        studentId,
        assignmentId: assignmentId ?? undefined,
        roundOrder: activeOrder,
        currentRoundIndex: initialIdx,
        status: 'IN_PROGRESS',
        roundAttemptIds: [],
        startedAt: new Date(),
      },
    });

    const firstRound = activeOrder[initialIdx];
    try {
      const attempt = await attemptsService.startOrResume(studentId, {
        roundType: firstRound,
        mockAssignmentId: session.assignmentId ?? undefined,
        mockSessionId: session.id,
      });
      session = await prisma.mockSession.update({
        where: { id: session.id },
        data: {
          roundAttemptIds: [...session.roundAttemptIds, attempt.id],
        },
      });
    } catch {
      // Allow session creation even if a particular round lacks seeded questions yet
    }

    return this.toDTO(session);
  },

  async getById(sessionId: string, studentId: string): Promise<MockSessionDTO> {
    if (!isValidObjectId(sessionId)) {
      throw new AppError('Mock session not found', 404, 'MOCK_SESSION_NOT_FOUND');
    }
    const session = await prisma.mockSession.findUnique({ where: { id: sessionId } });
    if (!session) throw new AppError('Mock session not found', 404, 'MOCK_SESSION_NOT_FOUND');
    if (session.studentId !== studentId) {
      throw new AppError('Access denied', 403, 'FORBIDDEN');
    }
    return this.toDTO(session);
  },

  async advanceNextRound(
    sessionId: string,
    studentId: string,
    options?: { skipBreak?: boolean }
  ): Promise<MockSessionDTO> {
    if (!isValidObjectId(sessionId)) {
      throw new AppError('Mock session not found', 404, 'MOCK_SESSION_NOT_FOUND');
    }
    const session = await prisma.mockSession.findUnique({ where: { id: sessionId } });
    if (!session) throw new AppError('Mock session not found', 404, 'MOCK_SESSION_NOT_FOUND');
    if (session.studentId !== studentId) {
      throw new AppError('Access denied', 403, 'FORBIDDEN');
    }

    if (session.status === 'COMPLETED') {
      return this.toDTO(session);
    }

    const fullMockCfg = await configsService.getFullMockConfig();

    let existingAttempts =
      session.roundAttemptIds.length > 0
        ? await prisma.roundAttempt.findMany({
            where: { id: { in: session.roundAttemptIds } },
          })
        : [];
    let attemptByRound = new Map(existingAttempts.map((a) => [a.roundType, a]));

    // F08: If currently waiting to start session.currentRoundIndex (break lobby / not yet created)
    const currentRoundType = session.roundOrder[session.currentRoundIndex] as RoundType | undefined;
    const currentAttempt = currentRoundType ? attemptByRound.get(currentRoundType) : undefined;

    if (currentRoundType && !currentAttempt) {
      if (
        session.breakEndsAt &&
        session.breakEndsAt.getTime() > Date.now() &&
        !options?.skipBreak
      ) {
        return this.toDTO(session);
      }

      const nextAttemptIds = [...session.roundAttemptIds];
      try {
        const attempt = await attemptsService.startOrResume(studentId, {
          roundType: currentRoundType,
          mockAssignmentId: session.assignmentId ?? undefined,
          mockSessionId: session.id,
        });
        if (!nextAttemptIds.includes(attempt.id)) {
          nextAttemptIds.push(attempt.id);
        }
      } catch {
        // Skip unseeded round gracefully
      }

      const entered = await prisma.mockSession.update({
        where: { id: sessionId },
        data: {
          status: 'IN_PROGRESS',
          breakEndsAt: null,
          roundAttemptIds: nextAttemptIds,
        },
      });
      return this.toDTO(entered);
    }

    // F06: Explicitly close skipped IN_PROGRESS attempt before advancing/finalizing
    if (currentAttempt && currentAttempt.status === AttemptStatus.IN_PROGRESS) {
      await attemptsService.finalizeAttempt(currentAttempt, AttemptStatus.AUTO_SUBMITTED);
      existingAttempts =
        session.roundAttemptIds.length > 0
          ? await prisma.roundAttempt.findMany({
              where: { id: { in: session.roundAttemptIds } },
            })
          : [];
      attemptByRound = new Map(existingAttempts.map((a) => [a.roundType, a]));
    }

    const completedStatuses = new Set<string>([
      'EVALUATED',
      'AUTO_SUBMITTED',
      'SUBMITTED',
      'PENDING_EVAL',
    ]);
    const canEnterRound = async (i: number): Promise<boolean> => {
      const rt = session.roundOrder[i] as RoundType;
      const att = attemptByRound.get(rt);
      if (att) return !completedStatuses.has(att.status);
      return hasAvailableQuestionsForRound(rt, studentId, session.assignmentId);
    };

    let nextIdx = -1;
    for (let i = session.currentRoundIndex + 1; i < session.roundOrder.length; i++) {
      if (await canEnterRound(i)) {
        nextIdx = i;
        break;
      }
    }
    if (nextIdx === -1) {
      for (let i = 0; i < session.currentRoundIndex; i++) {
        if (await canEnterRound(i)) {
          nextIdx = i;
          break;
        }
      }
    }

    if (nextIdx === -1) {
      const weightMeta = await computeSessionWeightsAndScore({
        session,
        attempts: existingAttempts,
      });
      const finalWeightedScore = weightMeta.finalWeightedScore;

      const sortedBands = [...fullMockCfg.readinessBands].sort(
        (a, b) => b.minScore - a.minScore
      );
      const band =
        sortedBands.find((b) => finalWeightedScore >= b.minScore) ??
        sortedBands[sortedBands.length - 1];

      const completed = await prisma.mockSession.update({
        where: { id: sessionId },
        data: {
          finalWeightedScore,
          readinessRating: band?.label ?? 'Developing',
          status: 'COMPLETED',
          completedAt: new Date(),
          breakEndsAt: null,
        },
      });
      return this.toDTO(completed);
    }

    const nextRound = session.roundOrder[nextIdx] as RoundType;
    const existingForNext = attemptByRound.get(nextRound);

    // F08: Enter break lobby WITHOUT consuming exam duration when break > 0 and attempt not created yet
    if (
      fullMockCfg.breakSecondsBetweenRounds > 0 &&
      !existingForNext &&
      !options?.skipBreak
    ) {
      const onBreak = await prisma.mockSession.update({
        where: { id: sessionId },
        data: {
          currentRoundIndex: nextIdx,
          status: 'ON_BREAK',
          breakEndsAt: new Date(Date.now() + fullMockCfg.breakSecondsBetweenRounds * 1000),
        },
      });
      return this.toDTO(onBreak);
    }

    const nextAttemptIds = [...session.roundAttemptIds];
    if (!existingForNext) {
      try {
        const attempt = await attemptsService.startOrResume(studentId, {
          roundType: nextRound,
          mockAssignmentId: session.assignmentId ?? undefined,
          mockSessionId: session.id,
        });
        if (!nextAttemptIds.includes(attempt.id)) {
          nextAttemptIds.push(attempt.id);
        }
      } catch {
        // Skip unseeded round gracefully
      }
    }

    const updated = await prisma.mockSession.update({
      where: { id: sessionId },
      data: {
        currentRoundIndex: nextIdx,
        status: 'IN_PROGRESS',
        breakEndsAt: null,
        roundAttemptIds: nextAttemptIds,
      },
    });
    return this.toDTO(updated);
  },
};

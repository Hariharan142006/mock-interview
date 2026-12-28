import { MockSession, RoundAttempt } from '@prisma/client';
import {
  AssignmentMode,
  AttemptStatus,
  GDSessionStatus,
  MockSessionDTO,
  RoundType,
} from '@mock/types';
import { prisma } from '../../config/prisma';
import { configsService } from '../configs/configs.service';

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export const COMPLETED_ATTEMPT_STATUSES = new Set<string>([
  AttemptStatus.EVALUATED,
  AttemptStatus.AUTO_SUBMITTED,
  AttemptStatus.SUBMITTED,
  AttemptStatus.PENDING_EVAL,
]);

export async function resolveStudentGdScore(studentId: string): Promise<{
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

export async function computeSessionWeightsAndScore(params: {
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

/**
 * Recomputes a MockSession's final weighted score/band and auto-completes it
 * once every configured round in roundOrder has finished.
 */
export async function syncMockSessionOutcome(mockSessionId?: string | null): Promise<void> {
  if (!mockSessionId) return;
  const session = await prisma.mockSession.findUnique({ where: { id: mockSessionId } });
  if (!session) return;

  const attempts =
    session.roundAttemptIds.length > 0
      ? await prisma.roundAttempt.findMany({ where: { id: { in: session.roundAttemptIds } } })
      : [];
  const attemptByRound = new Map(attempts.map((a) => [a.roundType, a]));

  const allRoundsAttemptedAndDone = session.roundOrder.every((rt) => {
    const att = attemptByRound.get(rt);
    return Boolean(att && COMPLETED_ATTEMPT_STATUSES.has(att.status));
  });

  if (session.status !== 'COMPLETED' && !allRoundsAttemptedAndDone) {
    return;
  }

  const fullMockCfg = await configsService.getFullMockConfig();
  const weightMeta = await computeSessionWeightsAndScore({ session, attempts });
  const finalWeightedScore = weightMeta.finalWeightedScore;
  const sortedBands = [...fullMockCfg.readinessBands].sort((a, b) => b.minScore - a.minScore);
  const band =
    sortedBands.find((b) => finalWeightedScore >= b.minScore) ??
    sortedBands[sortedBands.length - 1];

  await prisma.mockSession.update({
    where: { id: session.id },
    data: {
      finalWeightedScore,
      readinessRating: band?.label ?? 'Developing',
      ...(session.status !== 'COMPLETED'
        ? { status: 'COMPLETED', completedAt: new Date(), breakEndsAt: null }
        : {}),
    },
  });
}

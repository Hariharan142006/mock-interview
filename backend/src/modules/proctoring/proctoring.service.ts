import { Prisma } from '@prisma/client';
import {
  AttemptStatus,
  ProctoringEventDTO,
  ProctoringRecordResultDTO,
  ProctoringViolationType,
} from '@mock/types';
import { isValidObjectId, prisma } from '../../config/prisma';
import { getSocketServer } from '../../sockets';
import { AppError } from '../../utils/AppError';
import { toProctoringEventDTO } from '../../utils/prisma-mappers';
import { attemptsService } from '../attempts/attempts.service';

const NON_PENALTY_TYPES = new Set<ProctoringViolationType>(['SNAPSHOT']);

export const proctoringService = {
  async recordEvent(
    attemptId: string,
    studentId: string,
    input: {
      type: ProctoringViolationType;
      severity?: 'LOW' | 'MEDIUM' | 'HIGH';
      metadata?: Record<string, unknown>;
      snapshotAssetId?: string;
    }
  ): Promise<ProctoringRecordResultDTO> {
    if (!isValidObjectId(attemptId)) {
      throw new AppError('Attempt not found', 404, 'ATTEMPT_NOT_FOUND');
    }
    const attempt = await prisma.roundAttempt.findUnique({ where: { id: attemptId } });
    if (!attempt) throw new AppError('Attempt not found', 404, 'ATTEMPT_NOT_FOUND');
    if (attempt.studentId !== studentId) {
      throw new AppError('Access denied', 403, 'FORBIDDEN');
    }

    const policy = attempt.proctoringPolicy;
    const maxViolations = policy?.maxViolations ?? 5;

    if (policy && policy.enabled === false) {
      return {
        event: {
          id: 'disabled',
          attemptId,
          studentId,
          type: input.type,
          severity: 'LOW',
          createdAt: new Date().toISOString(),
        },
        violationCount: 0,
        maxViolations: 0,
        autoSubmitted: false,
      };
    }

    const severity =
      input.severity ??
      (input.type === 'MULTI_FACE' || input.type === 'FULLSCREEN_EXIT'
        ? 'HIGH'
        : input.type === 'SNAPSHOT'
        ? 'LOW'
        : 'MEDIUM');

    const eventDoc = await prisma.proctoringEvent.create({
      data: {
        attemptId,
        studentId,
        type: input.type,
        severity,
        metadata: input.metadata ? (input.metadata as Prisma.InputJsonValue) : undefined,
        snapshotAssetId:
          input.snapshotAssetId && isValidObjectId(input.snapshotAssetId)
            ? input.snapshotAssetId
            : undefined,
      },
    });

    const [violationCount, tabViolationCount] = await Promise.all([
      prisma.proctoringEvent.count({
        where: {
          attemptId,
          type: { not: 'SNAPSHOT' },
        },
      }),
      prisma.proctoringEvent.count({
        where: {
          attemptId,
          type: { in: ['TAB_SWITCH', 'WINDOW_BLUR'] },
        },
      }),
    ]);

    const limitExceeded =
      violationCount >= maxViolations ||
      (policy?.tabSwitchLimit > 0 && tabViolationCount >= policy.tabSwitchLimit);

    let autoSubmitted = false;

    if (
      !NON_PENALTY_TYPES.has(input.type) &&
      attempt.status === AttemptStatus.IN_PROGRESS &&
      policy?.autoSubmitOnViolation &&
      limitExceeded
    ) {
      await attemptsService.finalizeAttempt(attempt, AttemptStatus.AUTO_SUBMITTED);
      autoSubmitted = true;
      getSocketServer()?.to(`attempt:${attemptId}`).emit('attempt:force-submitted', {
        attemptId,
        reason: 'PROCTORING_THRESHOLD_EXCEEDED',
        violationCount,
      });
    }

    return {
      event: toProctoringEventDTO(eventDoc),
      violationCount,
      maxViolations,
      autoSubmitted,
    };
  },

  async listEvents(attemptId: string): Promise<ProctoringEventDTO[]> {
    if (!isValidObjectId(attemptId)) return [];
    const docs = await prisma.proctoringEvent.findMany({
      where: { attemptId },
      orderBy: { createdAt: 'asc' },
      take: 500,
    });
    return docs.map(toProctoringEventDTO);
  },
};

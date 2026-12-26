import { Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth.middleware';
import { asyncHandler } from '../../utils/asyncHandler';
import { auditService } from '../audit/audit.service';
import { evaluationsService } from './evaluations.service';

export const evaluationsController = {
  listQueue: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await evaluationsService.listQueueForFaculty(
      req.user!.sub,
      req.query as Record<string, unknown>
    );
    res.json({ success: true, data });
  }),

  submitReview: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await evaluationsService.submitReview(
      String(req.params.id),
      req.user!.sub,
      req.body
    );
    res.json({ success: true, data });
  }),

  overrideScore: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await evaluationsService.overrideAttemptScore(
      String(req.params.attemptId),
      req.user!.sub,
      req.body
    );
    res.json({ success: true, data });
  }),

  adminPendingCounts: asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const data = await evaluationsService.getPendingCountsByBatch();
    res.json({ success: true, data });
  }),

  adminSubmitReview: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await evaluationsService.submitReview(
      String(req.params.id),
      req.user!.sub,
      req.body,
      { skipFacultyAuthCheck: true }
    );
    await auditService.record({
      actorId: req.user!.sub,
      actorRole: req.user!.role,
      action: 'ADMIN_EVALUATE_TASK',
      resourceType: 'EvaluationTask',
      resourceId: data.id,
      after: {
        attemptId: data.attemptId,
        studentId: data.studentId,
        subType: data.subType,
        status: data.status,
        finalAveragedScore: data.finalAveragedScore,
      },
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.json({ success: true, data });
  }),

  adminOverrideScore: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await evaluationsService.overrideAttemptScore(
      String(req.params.attemptId),
      req.user!.sub,
      req.body
    );
    await auditService.record({
      actorId: req.user!.sub,
      actorRole: req.user!.role,
      action: 'ADMIN_OVERRIDE_SCORE',
      resourceType: 'RoundAttempt',
      resourceId: data.attemptId,
      after: data as unknown as Record<string, unknown>,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.json({ success: true, data });
  }),
};

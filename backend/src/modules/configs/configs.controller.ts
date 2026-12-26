import { Response } from 'express';
import { RoundType } from '@mock/types';
import { AuthenticatedRequest } from '../../middleware/auth.middleware';
import { AppError } from '../../utils/AppError';
import { asyncHandler } from '../../utils/asyncHandler';
import { auditService } from '../audit/audit.service';
import { configsService } from './configs.service';

export const configsController = {
  listRounds: asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const data = await configsService.listRoundConfigs();
    res.json({ success: true, data });
  }),

  updateRound: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const roundType = Number(req.params.roundType) as RoundType;
    if (![1, 2, 3, 4, 5, 6].includes(roundType)) {
      throw new AppError('Invalid roundType (must be 1-6)', 400, 'INVALID_ROUND_TYPE');
    }

    const { before, after } = await configsService.updateRoundConfig(roundType, req.body);
    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'ROUND_CONFIG_UPDATE',
      resourceType: 'RoundConfig',
      resourceId: String(roundType),
      before: before as unknown as Record<string, unknown>,
      after: after as unknown as Record<string, unknown>,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.json({ success: true, data: after });
  }),

  updateProctoring: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const roundType = Number(req.params.roundType) as RoundType;
    if (![1, 2, 3, 4, 5, 6].includes(roundType)) {
      throw new AppError('Invalid roundType (must be 1-6)', 400, 'INVALID_ROUND_TYPE');
    }

    const { before, after } = await configsService.updateProctoringPolicy(roundType, req.body);
    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'PROCTORING_POLICY_UPDATE',
      resourceType: 'RoundConfig',
      resourceId: String(roundType),
      before: before as unknown as Record<string, unknown>,
      after: after as unknown as Record<string, unknown>,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.json({ success: true, data: after });
  }),

  getFullMock: asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const data = await configsService.getFullMockConfig();
    res.json({ success: true, data });
  }),

  updateFullMock: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { before, after } = await configsService.updateFullMockConfig(req.body);
    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'FULL_MOCK_CONFIG_UPDATE',
      resourceType: 'FullMockConfig',
      resourceId: after.id,
      before: before as unknown as Record<string, unknown>,
      after: after as unknown as Record<string, unknown>,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.json({ success: true, data: after });
  }),

  listRubrics: asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const data = await configsService.listRubrics();
    res.json({ success: true, data });
  }),

  createRubric: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await configsService.createRubric(req.body);
    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'RUBRIC_CREATE',
      resourceType: 'Rubric',
      resourceId: data.id,
      after: data as unknown as Record<string, unknown>,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ success: true, data });
  }),

  updateRubric: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { before, after } = await configsService.updateRubric(String(req.params.id), req.body);
    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'RUBRIC_UPDATE',
      resourceType: 'Rubric',
      resourceId: after.id,
      before: before as unknown as Record<string, unknown>,
      after: after as unknown as Record<string, unknown>,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.json({ success: true, data: after });
  }),

  getRound5AI: asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const data = await configsService.getRound5AIConfig();
    res.json({ success: true, data });
  }),

  updateRound5AI: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { before, after } = await configsService.updateRound5AIConfig(req.body);
    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'ROUND5_AI_CONFIG_UPDATE',
      resourceType: 'AIConfig',
      resourceId: after.id,
      before: before as unknown as Record<string, unknown>,
      after: after as unknown as Record<string, unknown>,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.json({ success: true, data: after });
  }),
};

import { Response } from 'express';
import { UserRole } from '@mock/types';
import { AuthenticatedRequest } from '../../middleware/auth.middleware';
import { asyncHandler } from '../../utils/asyncHandler';
import { aiCodingService } from './ai-coding.service';

export const aiCodingController = {
  sendPrompt: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await aiCodingService.sendPrompt(
      String(req.params.attemptId),
      req.user!.sub,
      req.body
    );
    res.json({ success: true, data });
  }),

  logEvent: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await aiCodingService.logCodeEvent(
      String(req.params.attemptId),
      req.user!.sub,
      req.body
    );
    res.json({ success: true, data });
  }),

  getSession: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const isPrivileged =
      req.user!.role === UserRole.FACULTY || req.user!.role === UserRole.SUPER_ADMIN;
    const data = await aiCodingService.getSessionLog(
      String(req.params.attemptId),
      req.user!.sub,
      isPrivileged
    );
    res.json({ success: true, data });
  }),

  getUsageSummary: asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const data = await aiCodingService.getUsageSummary();
    res.json({ success: true, data });
  }),
};

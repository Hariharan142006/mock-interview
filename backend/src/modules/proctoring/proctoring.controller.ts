import { Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth.middleware';
import { asyncHandler } from '../../utils/asyncHandler';
import { proctoringService } from './proctoring.service';

export const proctoringController = {
  recordEvent: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await proctoringService.recordEvent(
      String(req.params.attemptId),
      req.user!.sub,
      req.body
    );
    res.status(201).json({ success: true, data });
  }),

  listEvents: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await proctoringService.listEvents(String(req.params.attemptId));
    res.json({ success: true, data });
  }),
};

import { Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth.middleware';
import { asyncHandler } from '../../utils/asyncHandler';
import { auditService } from './audit.service';

export const auditController = {
  list: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await auditService.list(req.query as Record<string, unknown>);
    res.json({
      success: true,
      data: result.items,
      meta: result.meta,
    });
  }),
};

import { Router } from 'express';
import { PortalType, UserRole } from '@mock/types';
import { authenticate } from '../../middleware/auth.middleware';
import { authorizePortal, authorizeRoles } from '../../middleware/rbac.middleware';
import { validateBody } from '../../middleware/validate.middleware';
import { aiCodingController } from './ai-coding.controller';
import { aiEventSchema, aiPromptSchema } from './ai-coding.validation';

export const aiCodingRouter = Router();

aiCodingRouter.use(authenticate);

aiCodingRouter.post(
  '/:attemptId/prompt',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.STUDENT),
  validateBody(aiPromptSchema),
  aiCodingController.sendPrompt
);

aiCodingRouter.post(
  '/:attemptId/event',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.STUDENT),
  validateBody(aiEventSchema),
  aiCodingController.logEvent
);

aiCodingRouter.get('/:attemptId/session', aiCodingController.getSession);

aiCodingRouter.get(
  '/admin/usage',
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  aiCodingController.getUsageSummary
);

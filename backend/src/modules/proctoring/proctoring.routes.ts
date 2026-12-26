import { Router } from 'express';
import { PortalType, UserRole } from '@mock/types';
import { authenticate } from '../../middleware/auth.middleware';
import { authorizePortal, authorizeRoles } from '../../middleware/rbac.middleware';
import { validateBody } from '../../middleware/validate.middleware';
import { proctoringController } from './proctoring.controller';
import { recordProctoringEventSchema } from './proctoring.validation';

export const proctoringRouter = Router();

proctoringRouter.use(authenticate);

proctoringRouter.post(
  '/:attemptId/event',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.STUDENT),
  validateBody(recordProctoringEventSchema),
  proctoringController.recordEvent
);

proctoringRouter.get('/:attemptId/events', proctoringController.listEvents);

import { Router } from 'express';
import { PortalType, UserRole } from '@mock/types';
import { authenticate } from '../../middleware/auth.middleware';
import { authorizePortal, authorizeRoles } from '../../middleware/rbac.middleware';
import { validateBody } from '../../middleware/validate.middleware';
import { evaluationsController } from './evaluations.controller';
import {
  overrideAttemptScoreSchema,
  submitEvaluationReviewSchema,
} from './evaluations.validation';

export const evaluationsRouter = Router();

evaluationsRouter.use(authenticate);

evaluationsRouter.get(
  '/faculty/queue',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.FACULTY),
  evaluationsController.listQueue
);

evaluationsRouter.post(
  '/faculty/:id/review',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.FACULTY),
  validateBody(submitEvaluationReviewSchema),
  evaluationsController.submitReview
);

evaluationsRouter.patch(
  '/attempts/:attemptId/override',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.FACULTY),
  validateBody(overrideAttemptScoreSchema),
  evaluationsController.overrideScore
);

evaluationsRouter.get(
  '/admin/pending-counts',
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  evaluationsController.adminPendingCounts
);

evaluationsRouter.post(
  '/admin/:id/review',
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  validateBody(submitEvaluationReviewSchema),
  evaluationsController.adminSubmitReview
);

evaluationsRouter.patch(
  '/admin/attempts/:attemptId/override',
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  validateBody(overrideAttemptScoreSchema),
  evaluationsController.adminOverrideScore
);

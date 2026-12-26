import { Router } from 'express';
import { PortalType, UserRole } from '@mock/types';
import { authenticate } from '../../middleware/auth.middleware';
import { authorizePortal, authorizeRoles } from '../../middleware/rbac.middleware';
import { validateBody } from '../../middleware/validate.middleware';
import { configsController } from './configs.controller';
import {
  createRubricSchema,
  proctoringPolicySchema,
  updateFullMockConfigSchema,
  updateRound5AIConfigSchema,
  updateRoundConfigSchema,
  updateRubricSchema,
} from './configs.validation';

export const configsRouter = Router();

// Candidate portal read access for active round/rubric definitions
configsRouter.get('/rounds', authenticate, configsController.listRounds);
configsRouter.get('/rubrics', authenticate, configsController.listRubrics);

// Super Admin configuration mutations
configsRouter.put(
  '/rounds/:roundType',
  authenticate,
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  validateBody(updateRoundConfigSchema),
  configsController.updateRound
);
configsRouter.put(
  '/proctoring/:roundType',
  authenticate,
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  validateBody(proctoringPolicySchema),
  configsController.updateProctoring
);
configsRouter.get(
  '/full-mock',
  authenticate,
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  configsController.getFullMock
);
configsRouter.put(
  '/full-mock',
  authenticate,
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  validateBody(updateFullMockConfigSchema),
  configsController.updateFullMock
);
configsRouter.post(
  '/rubrics',
  authenticate,
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  validateBody(createRubricSchema),
  configsController.createRubric
);
configsRouter.put(
  '/rubrics/:id',
  authenticate,
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  validateBody(updateRubricSchema),
  configsController.updateRubric
);
configsRouter.get(
  '/ai-round5',
  authenticate,
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  configsController.getRound5AI
);
configsRouter.put(
  '/ai-round5',
  authenticate,
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  validateBody(updateRound5AIConfigSchema),
  configsController.updateRound5AI
);

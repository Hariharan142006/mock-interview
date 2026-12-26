import { Router } from 'express';
import { PortalType, UserRole } from '@mock/types';
import { authenticate } from '../../middleware/auth.middleware';
import { authorizePortal, authorizeRoles } from '../../middleware/rbac.middleware';
import { validateBody } from '../../middleware/validate.middleware';
import { assignmentsController } from './assignments.controller';
import {
  assignRoundQuestionsSchema,
  createAssignmentSchema,
  rollbackAttemptSchema,
  updateAssignmentSchema,
} from './assignments.validation';

export const assignmentsRouter = Router();

assignmentsRouter.use(authenticate);

// Faculty endpoints (Candidate Portal)
assignmentsRouter.post(
  '/faculty',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.FACULTY),
  validateBody(createAssignmentSchema),
  assignmentsController.create
);
assignmentsRouter.get(
  '/faculty',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.FACULTY),
  assignmentsController.listFaculty
);
assignmentsRouter.get(
  '/faculty/:id/monitor',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.FACULTY),
  assignmentsController.monitorFaculty
);
assignmentsRouter.get(
  '/faculty/:id/export',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.FACULTY),
  assignmentsController.exportFaculty
);

// Student endpoints (Candidate Portal)
assignmentsRouter.get(
  '/student',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.STUDENT),
  assignmentsController.listStudent
);
assignmentsRouter.get(
  '/student/:id',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.STUDENT),
  assignmentsController.getStudentById
);

// Super Admin endpoints (Admin Portal)
assignmentsRouter.get(
  '/admin',
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  assignmentsController.listAdmin
);
assignmentsRouter.post(
  '/admin',
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  validateBody(createAssignmentSchema),
  assignmentsController.createAdmin
);
assignmentsRouter.get(
  '/admin/:id',
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  assignmentsController.getAdminById
);
assignmentsRouter.get(
  '/admin/:id/monitor',
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  assignmentsController.monitorAdmin
);
assignmentsRouter.get(
  '/admin/:id/export',
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  assignmentsController.exportAdmin
);
assignmentsRouter.put(
  '/admin/:id/questions',
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  validateBody(assignRoundQuestionsSchema),
  assignmentsController.assignQuestionsAdmin
);
assignmentsRouter.post(
  '/admin/:id/force-submit/:attemptId',
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  assignmentsController.forceSubmitAdmin
);
assignmentsRouter.post(
  '/admin/:id/rollback',
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  validateBody(rollbackAttemptSchema),
  assignmentsController.rollbackAdmin
);
assignmentsRouter.patch(
  '/admin/:id',
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  validateBody(updateAssignmentSchema),
  assignmentsController.updateAdmin
);
assignmentsRouter.delete(
  '/admin/:id',
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  assignmentsController.deleteAdmin
);

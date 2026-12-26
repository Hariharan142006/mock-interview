import { Router } from 'express';
import { PortalType, UserRole } from '@mock/types';
import { authenticate } from '../../middleware/auth.middleware';
import { authorizePortal, authorizeRoles } from '../../middleware/rbac.middleware';
import { validateBody } from '../../middleware/validate.middleware';
import { orgsController } from './orgs.controller';
import {
  createBatchSchema,
  createDepartmentSchema,
  createOrgSchema,
  facultyCreateBatchSchema,
  updateBatchEvaluatorsSchema,
  updateBatchSchema,
  updateDepartmentSchema,
  updateOrgSchema,
} from './orgs.validation';

export const orgsRouter = Router();

// Admin Org / Department / Batch routes
orgsRouter.get(
  '/organizations',
  authenticate,
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  orgsController.listOrganizations
);
orgsRouter.post(
  '/organizations',
  authenticate,
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  validateBody(createOrgSchema),
  orgsController.createOrganization
);
orgsRouter.patch(
  '/organizations/:id',
  authenticate,
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  validateBody(updateOrgSchema),
  orgsController.updateOrganization
);
orgsRouter.delete(
  '/organizations/:id',
  authenticate,
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  orgsController.deleteOrganization
);

orgsRouter.get(
  '/departments',
  authenticate,
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  orgsController.listDepartments
);
orgsRouter.post(
  '/departments',
  authenticate,
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  validateBody(createDepartmentSchema),
  orgsController.createDepartment
);
orgsRouter.patch(
  '/departments/:id',
  authenticate,
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  validateBody(updateDepartmentSchema),
  orgsController.updateDepartment
);
orgsRouter.delete(
  '/departments/:id',
  authenticate,
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  orgsController.deleteDepartment
);

orgsRouter.get(
  '/batches',
  authenticate,
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  orgsController.listBatches
);
orgsRouter.post(
  '/batches',
  authenticate,
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  validateBody(createBatchSchema),
  orgsController.createBatch
);
orgsRouter.patch(
  '/batches/:id',
  authenticate,
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  validateBody(updateBatchSchema),
  orgsController.updateBatch
);
orgsRouter.delete(
  '/batches/:id',
  authenticate,
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  orgsController.deleteBatch
);
orgsRouter.patch(
  '/batches/:id/evaluators',
  authenticate,
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  validateBody(updateBatchEvaluatorsSchema),
  orgsController.updateBatchEvaluators
);

// Faculty batch routes (Candidate Portal)
orgsRouter.get(
  '/faculty/batches',
  authenticate,
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.FACULTY),
  orgsController.listFacultyBatches
);
orgsRouter.get(
  '/faculty/batches/:batchId/students',
  authenticate,
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.FACULTY),
  orgsController.getFacultyBatchStudentsMonitor
);
orgsRouter.post(
  '/faculty/batches',
  authenticate,
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.FACULTY),
  validateBody(facultyCreateBatchSchema),
  orgsController.createFacultyBatch
);

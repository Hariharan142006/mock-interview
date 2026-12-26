import { Router } from 'express';
import { PortalType, UserRole } from '@mock/types';
import { authenticate } from '../../middleware/auth.middleware';
import { authorizePortal, authorizeRoles } from '../../middleware/rbac.middleware';
import { csvUpload } from '../../middleware/upload.middleware';
import { validateBody } from '../../middleware/validate.middleware';
import { usersController } from './users.controller';
import {
  adminCreateUserSchema,
  adminUpdateUserSchema,
  updateProfileSchema,
} from './users.validation';

export const usersRouter = Router();

usersRouter.get('/profile', authenticate, usersController.getProfile);
usersRouter.patch(
  '/profile',
  authenticate,
  validateBody(updateProfileSchema),
  usersController.updateProfile
);

// Faculty batch CSV import (Candidate Portal)
usersRouter.post(
  '/faculty/batches/:batchId/import-students',
  authenticate,
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.FACULTY),
  csvUpload.single('file'),
  usersController.facultyImportBatchStudents
);

// Super Admin user management (Admin Portal)
usersRouter.get(
  '/admin',
  authenticate,
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  usersController.adminListUsers
);
usersRouter.post(
  '/admin',
  authenticate,
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  validateBody(adminCreateUserSchema),
  usersController.adminCreateUser
);
usersRouter.patch(
  '/admin/:id',
  authenticate,
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  validateBody(adminUpdateUserSchema),
  usersController.adminUpdateUser
);
usersRouter.delete(
  '/admin/:id',
  authenticate,
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  usersController.adminDeleteUser
);
usersRouter.post(
  '/admin/import',
  authenticate,
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  csvUpload.single('file'),
  usersController.adminBulkImport
);

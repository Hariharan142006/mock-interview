import { Router } from 'express';
import { PortalType, UserRole } from '@mock/types';
import { authenticate } from '../../middleware/auth.middleware';
import { authorizePortal, authorizeRoles } from '../../middleware/rbac.middleware';
import { validateBody } from '../../middleware/validate.middleware';
import { gdController } from './gd.controller';
import {
  autoAllocateBatchSchema,
  createGDSessionSchema,
  gdEvaluateParticipantSchema,
  gdPeerFeedbackSchema,
  gdPrivateNoteSchema,
  gdTelemetrySchema,
  joinGDByCodeSchema,
  updateGDPhaseSchema,
  updateGDSessionSchema,
  updateGDSettingsSchema,
} from './gd.validation';

export const gdRouter = Router();

gdRouter.use(authenticate);

// Super Admin GD settings & session overview
gdRouter.get(
  '/admin/settings',
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  gdController.getSettings
);
gdRouter.put(
  '/admin/settings',
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  validateBody(updateGDSettingsSchema),
  gdController.updateSettings
);
gdRouter.get(
  '/admin/sessions',
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  gdController.listAdmin
);

gdRouter.get(
  '/topics',
  authorizeRoles(UserRole.FACULTY, UserRole.SUPER_ADMIN),
  gdController.listTopics
);
gdRouter.get(
  '/batches/:batchId/students',
  authorizeRoles(UserRole.FACULTY, UserRole.SUPER_ADMIN),
  gdController.listBatchStudents
);
gdRouter.get(
  '/admin/faculty',
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  gdController.listFacultyOptions
);

// Session creation & batch group allocation (Faculty or Super Admin)
gdRouter.post(
  '/sessions',
  authorizeRoles(UserRole.FACULTY, UserRole.SUPER_ADMIN),
  validateBody(createGDSessionSchema),
  gdController.createSession
);
gdRouter.post(
  '/sessions/batch-allocate',
  authorizeRoles(UserRole.FACULTY, UserRole.SUPER_ADMIN),
  validateBody(autoAllocateBatchSchema),
  gdController.autoAllocateBatch
);

// Faculty & Student listings
gdRouter.get(
  '/faculty/sessions',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.FACULTY),
  gdController.listFaculty
);
gdRouter.get(
  '/student/sessions',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.STUDENT),
  gdController.listStudent
);
gdRouter.post(
  '/sessions/join-by-code',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.STUDENT),
  validateBody(joinGDByCodeSchema),
  gdController.joinByCode
);

// Live Room Operations
gdRouter.get('/sessions/:id', gdController.getById);
gdRouter.patch(
  '/sessions/:id',
  authorizeRoles(UserRole.FACULTY, UserRole.SUPER_ADMIN),
  validateBody(updateGDSessionSchema),
  gdController.updateSession
);
gdRouter.delete(
  '/sessions/:id',
  authorizeRoles(UserRole.FACULTY, UserRole.SUPER_ADMIN),
  gdController.deleteSession
);
gdRouter.post('/sessions/:id/token', gdController.getToken);
gdRouter.patch(
  '/sessions/:id/phase',
  authorizeRoles(UserRole.FACULTY, UserRole.SUPER_ADMIN),
  validateBody(updateGDPhaseSchema),
  gdController.advancePhase
);
gdRouter.post(
  '/sessions/:id/telemetry',
  authorizeRoles(UserRole.STUDENT),
  validateBody(gdTelemetrySchema),
  gdController.recordTelemetry
);
gdRouter.post(
  '/sessions/:id/evaluate',
  authorizeRoles(UserRole.FACULTY, UserRole.SUPER_ADMIN),
  validateBody(gdEvaluateParticipantSchema),
  gdController.evaluateParticipant
);
gdRouter.post(
  '/sessions/:id/private-notes',
  authorizeRoles(UserRole.FACULTY, UserRole.SUPER_ADMIN),
  validateBody(gdPrivateNoteSchema),
  gdController.addPrivateNote
);
gdRouter.delete(
  '/sessions/:id/private-notes/:noteId',
  authorizeRoles(UserRole.FACULTY, UserRole.SUPER_ADMIN),
  gdController.deletePrivateNote
);
gdRouter.post(
  '/sessions/:id/peer-feedback',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.STUDENT),
  validateBody(gdPeerFeedbackSchema),
  gdController.submitPeerFeedback
);

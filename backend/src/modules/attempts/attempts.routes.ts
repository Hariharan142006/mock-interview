import { Router } from 'express';
import { PortalType, UserRole } from '@mock/types';
import { authenticate } from '../../middleware/auth.middleware';
import { authorizePortal, authorizeRoles } from '../../middleware/rbac.middleware';
import { validateBody } from '../../middleware/validate.middleware';
import { attemptsController } from './attempts.controller';
import {
  audioPlaySchema,
  autosaveAttemptSchema,
  browserCodeSubmissionSchema,
  codeExecutionSchema,
  debugHintSchema,
  startAttemptSchema,
} from './attempts.validation';

export const attemptsRouter = Router();

attemptsRouter.use(authenticate);

attemptsRouter.post(
  '/mock-sessions/start',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.STUDENT),
  attemptsController.startMockSession
);
attemptsRouter.get(
  '/mock-sessions/:sessionId',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.STUDENT),
  attemptsController.getMockSession
);
attemptsRouter.post(
  '/mock-sessions/:sessionId/next',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.STUDENT),
  attemptsController.advanceMockSession
);

attemptsRouter.post(
  '/start',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.STUDENT),
  validateBody(startAttemptSchema),
  attemptsController.start
);
attemptsRouter.get(
  '/history',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.STUDENT),
  attemptsController.history
);
attemptsRouter.get(
  '/:id',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.STUDENT),
  attemptsController.getById
);
attemptsRouter.put(
  '/:id/autosave',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.STUDENT),
  validateBody(autosaveAttemptSchema),
  attemptsController.autosave
);
attemptsRouter.post(
  '/:id/submit',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.STUDENT),
  attemptsController.submit
);
attemptsRouter.post(
  '/:id/code/run',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.STUDENT),
  validateBody(codeExecutionSchema),
  attemptsController.runCode
);
attemptsRouter.post(
  '/:id/code/submit',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.STUDENT),
  validateBody(codeExecutionSchema),
  attemptsController.submitCode
);
attemptsRouter.post(
  '/:id/code/browser-inputs',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.STUDENT),
  validateBody(debugHintSchema),
  attemptsController.browserTestInputs
);
attemptsRouter.post(
  '/:id/code/browser-submit',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.STUDENT),
  validateBody(browserCodeSubmissionSchema),
  attemptsController.submitBrowserCode
);
attemptsRouter.post(
  '/:id/debug/hint',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.STUDENT),
  validateBody(debugHintSchema),
  attemptsController.unlockHint
);
attemptsRouter.post(
  '/:id/audio-play',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.STUDENT),
  validateBody(audioPlaySchema),
  attemptsController.recordAudioPlay
);
attemptsRouter.get('/:id/result', attemptsController.result);

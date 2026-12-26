import { Response } from 'express';
import { UserRole } from '@mock/types';
import { AuthenticatedRequest } from '../../middleware/auth.middleware';
import { asyncHandler } from '../../utils/asyncHandler';
import { attemptsService } from './attempts.service';
import { mockSessionService } from './mock-session.service';

export const attemptsController = {
  start: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await attemptsService.startOrResume(req.user!.sub, req.body);
    res.status(201).json({ success: true, data });
  }),

  getById: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await attemptsService.getAttempt(String(req.params.id), req.user!.sub);
    res.json({ success: true, data });
  }),

  autosave: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await attemptsService.autosave(
      String(req.params.id),
      req.user!.sub,
      req.body.answers
    );
    res.json({ success: true, data });
  }),

  submit: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await attemptsService.submitAttempt(String(req.params.id), req.user!.sub);
    res.json({ success: true, data });
  }),

  result: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const isPrivileged =
      req.user!.role === UserRole.FACULTY || req.user!.role === UserRole.SUPER_ADMIN;
    const data = await attemptsService.getResult(
      String(req.params.id),
      req.user!.sub,
      isPrivileged
    );
    res.json({ success: true, data });
  }),

  history: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await attemptsService.listStudentHistory(req.user!.sub);
    res.json({ success: true, data });
  }),

  runCode: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await attemptsService.runCode(String(req.params.id), req.user!.sub, req.body);
    res.json({ success: true, data });
  }),

  submitCode: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await attemptsService.submitCode(
      String(req.params.id),
      req.user!.sub,
      req.body
    );
    res.json({ success: true, data });
  }),

  browserTestInputs: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await attemptsService.getBrowserTestInputs(
      String(req.params.id),
      req.user!.sub,
      req.body.questionId
    );
    res.json({ success: true, data });
  }),

  submitBrowserCode: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await attemptsService.submitBrowserEvaluatedCode(
      String(req.params.id),
      req.user!.sub,
      req.body
    );
    res.json({ success: true, data });
  }),

  unlockHint: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await attemptsService.unlockDebugHint(
      String(req.params.id),
      req.user!.sub,
      req.body.questionId
    );
    res.json({ success: true, data });
  }),

  recordAudioPlay: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await attemptsService.recordAudioPlay(
      String(req.params.id),
      req.user!.sub,
      req.body.questionId
    );
    res.json({ success: true, data });
  }),

  startMockSession: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await mockSessionService.start(req.user!.sub, req.body?.assignmentId);
    res.status(201).json({ success: true, data });
  }),

  getMockSession: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await mockSessionService.getById(
      String(req.params.sessionId),
      req.user!.sub
    );
    res.json({ success: true, data });
  }),

  advanceMockSession: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await mockSessionService.advanceNextRound(
      String(req.params.sessionId),
      req.user!.sub,
      { skipBreak: Boolean(req.body?.skipBreak) }
    );
    res.json({ success: true, data });
  }),
};

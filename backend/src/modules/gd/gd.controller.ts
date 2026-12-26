import { Response } from 'express';
import { QuestionSubType, RoundType, UserRole } from '@mock/types';
import { prisma } from '../../config/prisma';
import { AuthenticatedRequest } from '../../middleware/auth.middleware';
import { asyncHandler } from '../../utils/asyncHandler';
import { toQuestionDTO } from '../../utils/prisma-mappers';
import { auditService } from '../audit/audit.service';
import { gdService } from './gd.service';

export const gdController = {
  getSettings: asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const data = await gdService.getSettings();
    res.json({ success: true, data });
  }),

  listTopics: asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const docs = await prisma.question.findMany({
      where: {
        roundType: RoundType.GROUP_DISCUSSION,
        subType: QuestionSubType.GD_TOPIC,
        isLatest: true,
        isActive: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: docs.map(toQuestionDTO) });
  }),

  updateSettings: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await gdService.updateSettings(req.body);
    res.json({ success: true, data });
  }),

  createSession: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await gdService.createSession(req.user!.sub, req.body);
    res.status(201).json({ success: true, data });
  }),

  updateSession: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { before, after } = await gdService.updateSession(
      String(req.params.id),
      req.user!.sub,
      req.user!.role,
      req.body
    );
    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'GD_SESSION_UPDATE',
      resourceType: 'GDSession',
      resourceId: after.id,
      before: { title: before.title, sessionCode: before.sessionCode, status: before.status },
      after: { title: after.title, sessionCode: after.sessionCode, status: after.status },
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.json({ success: true, data: after });
  }),

  deleteSession: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const removed = await gdService.deleteSession(
      String(req.params.id),
      req.user!.sub,
      req.user!.role
    );
    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'GD_SESSION_DELETE',
      resourceType: 'GDSession',
      resourceId: removed.id,
      before: { title: removed.title, sessionCode: removed.sessionCode },
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.json({ success: true, data: { deleted: true, id: removed.id } });
  }),

  autoAllocateBatch: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await gdService.autoAllocateBatch(req.user!.sub, req.body);
    res.status(201).json({ success: true, data });
  }),

  listAdmin: asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const data = await gdService.listSessions({}, true);
    res.json({ success: true, data });
  }),

  listFaculty: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await gdService.listSessions({ facultyId: req.user!.sub }, true);
    res.json({ success: true, data });
  }),

  listStudent: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await gdService.listSessions({ studentId: req.user!.sub }, false);
    res.json({ success: true, data });
  }),

  listBatchStudents: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await gdService.listBatchStudents(String(req.params.batchId));
    res.json({ success: true, data });
  }),

  listFacultyOptions: asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const data = await gdService.listFacultyOptions();
    res.json({ success: true, data });
  }),

  joinByCode: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await gdService.joinByCode(req.user!.sub, req.body.sessionCode);
    res.json({ success: true, data });
  }),

  getById: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const includePrivate =
      req.user?.role === UserRole.FACULTY || req.user?.role === UserRole.SUPER_ADMIN;
    const data = await gdService.getSession(String(req.params.id), includePrivate, {
      id: req.user!.sub,
      role: req.user!.role,
    });
    res.json({ success: true, data });
  }),

  getToken: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await gdService.getLiveKitToken(
      String(req.params.id),
      req.user!.sub,
      req.user!.role
    );
    res.json({ success: true, data });
  }),

  advancePhase: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await gdService.advancePhase(String(req.params.id), req.body.status, {
      id: req.user!.sub,
      role: req.user!.role,
    });
    res.json({ success: true, data });
  }),

  recordTelemetry: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await gdService.recordTelemetry(
      String(req.params.id),
      req.user!.sub,
      req.body
    );
    res.json({ success: true, data });
  }),

  evaluateParticipant: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await gdService.evaluateParticipant(
      String(req.params.id),
      req.user!.sub,
      req.body,
      req.user!.role
    );
    res.json({ success: true, data });
  }),

  addPrivateNote: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await gdService.savePrivateNote(
      String(req.params.id),
      req.user!.sub,
      req.user!.role,
      req.body
    );
    res.status(201).json({ success: true, data });
  }),

  deletePrivateNote: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await gdService.deletePrivateNote(
      String(req.params.id),
      String(req.params.noteId),
      req.user!.sub,
      req.user!.role
    );
    res.json({ success: true, data });
  }),

  submitPeerFeedback: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await gdService.submitPeerFeedback(
      String(req.params.id),
      req.user!.sub,
      req.body
    );
    res.json({ success: true, data });
  }),
};

import { Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth.middleware';
import { asyncHandler } from '../../utils/asyncHandler';
import { auditService } from '../audit/audit.service';
import { assignmentsService } from './assignments.service';

export const assignmentsController = {
  create: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await assignmentsService.create(req.user!.sub, req.body);
    res.status(201).json({ success: true, data });
  }),

  listFaculty: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await assignmentsService.listForFaculty(req.user!.sub);
    res.json({ success: true, data });
  }),

  monitorFaculty: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await assignmentsService.monitorFaculty(String(req.params.id), req.user!.sub);
    res.json({ success: true, data });
  }),

  exportFaculty: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const rawFormat = typeof req.query.format === 'string' ? req.query.format : 'excel';
    const format: 'excel' | 'csv' | 'pdf' =
      rawFormat === 'csv' || rawFormat === 'pdf' ? rawFormat : 'excel';
    const result = await assignmentsService.exportFaculty(
      String(req.params.id),
      req.user!.sub,
      format
    );
    res.setHeader('Content-Type', result.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    res.send(result.buffer);
  }),

  listStudent: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await assignmentsService.listForStudent(req.user!.sub);
    res.json({ success: true, data });
  }),

  getStudentById: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await assignmentsService.getForStudentById(
      req.user!.sub,
      String(req.params.id)
    );
    res.json({ success: true, data });
  }),

  listAdmin: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await assignmentsService.listAllAdmin({
      batchId: typeof req.query.batchId === 'string' ? req.query.batchId : undefined,
      mode: typeof req.query.mode === 'string' ? req.query.mode : undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
    });
    res.json({ success: true, data });
  }),

  getAdminById: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await assignmentsService.getByIdAdmin(String(req.params.id));
    res.json({ success: true, data });
  }),

  monitorAdmin: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await assignmentsService.monitorAdmin(String(req.params.id));
    res.json({ success: true, data });
  }),

  exportAdmin: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const rawFormat = typeof req.query.format === 'string' ? req.query.format : 'excel';
    const format: 'excel' | 'csv' | 'pdf' =
      rawFormat === 'csv' || rawFormat === 'pdf' ? rawFormat : 'excel';
    const result = await assignmentsService.exportAdmin(String(req.params.id), format);
    res.setHeader('Content-Type', result.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    res.send(result.buffer);
  }),

  assignQuestionsAdmin: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await assignmentsService.assignQuestionsAdmin(
      String(req.params.id),
      req.body.roundQuestionMap
    );
    await auditService.record({
      actorId: req.user!.sub,
      actorRole: req.user!.role,
      action: 'ASSIGN_ASSESSMENT_QUESTIONS',
      resourceType: 'TestAssignment',
      resourceId: result.after.id,
      before: { roundQuestionMap: result.before.roundQuestionMap },
      after: { roundQuestionMap: result.after.roundQuestionMap },
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.json({ success: true, data: result.after });
  }),

  forceSubmitAdmin: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const attempt = await assignmentsService.forceSubmitAttemptAdmin(
      String(req.params.id),
      String(req.params.attemptId)
    );
    await auditService.record({
      actorId: req.user!.sub,
      actorRole: req.user!.role,
      action: 'FORCE_SUBMIT_ATTEMPT',
      resourceType: 'RoundAttempt',
      resourceId: String(req.params.attemptId),
      after: { assignmentId: String(req.params.id), status: attempt.status },
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.json({ success: true, data: attempt });
  }),

  rollbackAdmin: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await assignmentsService.rollbackAdmin(String(req.params.id), req.body);
    await auditService.record({
      actorId: req.user!.sub,
      actorRole: req.user!.role,
      action: 'ROLLBACK_ASSESSMENT_ATTEMPT',
      resourceType: 'TestAssignment',
      resourceId: String(req.params.id),
      before: result.before,
      after: result.after,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.json({ success: true, data: result.summary });
  }),

  createAdmin: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await assignmentsService.create(req.user!.sub, req.body, {
      skipFacultyBatchCheck: true,
    });
    await auditService.record({
      actorId: req.user!.sub,
      actorRole: req.user!.role,
      action: 'CREATE_ASSESSMENT',
      resourceType: 'TestAssignment',
      resourceId: data.id,
      after: data as unknown as Record<string, unknown>,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ success: true, data });
  }),

  updateAdmin: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await assignmentsService.updateAdmin(String(req.params.id), req.body);
    await auditService.record({
      actorId: req.user!.sub,
      actorRole: req.user!.role,
      action: 'UPDATE_ASSESSMENT',
      resourceType: 'TestAssignment',
      resourceId: result.after.id,
      before: result.before as unknown as Record<string, unknown>,
      after: result.after as unknown as Record<string, unknown>,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.json({ success: true, data: result.after });
  }),

  deleteAdmin: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const removed = await assignmentsService.deleteAdmin(String(req.params.id));
    await auditService.record({
      actorId: req.user!.sub,
      actorRole: req.user!.role,
      action: 'DELETE_ASSESSMENT',
      resourceType: 'TestAssignment',
      resourceId: removed.id,
      before: removed as unknown as Record<string, unknown>,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.json({ success: true, data: { deleted: true, id: removed.id } });
  }),
};

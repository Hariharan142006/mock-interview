import { Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth.middleware';
import { AppError } from '../../utils/AppError';
import { asyncHandler } from '../../utils/asyncHandler';
import { auditService } from '../audit/audit.service';
import { questionsService } from './questions.service';

export const questionsController = {
  list: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await questionsService.list(req.query as Record<string, unknown>);
    res.json({ success: true, data: result.items, meta: result.meta });
  }),

  getById: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await questionsService.getById(String(req.params.id));
    res.json({ success: true, data });
  }),

  getVersions: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await questionsService.getVersions(String(req.params.groupId));
    res.json({ success: true, data });
  }),

  create: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await questionsService.create(req.body, req.user?.sub);
    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'QUESTION_CREATE',
      resourceType: 'Question',
      resourceId: data.id,
      after: { title: data.title, roundType: data.roundType, version: data.version },
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ success: true, data });
  }),

  update: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { before, after } = await questionsService.createNewVersion(
      String(req.params.id),
      req.body,
      req.user?.sub
    );
    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'QUESTION_VERSION_UPDATE',
      resourceType: 'Question',
      resourceId: after.id,
      before: { version: before.version, title: before.title },
      after: { version: after.version, title: after.title },
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.json({ success: true, data: after });
  }),

  updateInPlace: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { before, after } = await questionsService.updateInPlace(
      String(req.params.id),
      req.body
    );
    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'QUESTION_UPDATE',
      resourceType: 'Question',
      resourceId: after.id,
      before: { version: before.version, title: before.title },
      after: { version: after.version, title: after.title },
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.json({ success: true, data: after });
  }),

  remove: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const removed = await questionsService.remove(String(req.params.id));
    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'QUESTION_DELETE',
      resourceType: 'Question',
      resourceId: removed.id,
      before: { title: removed.title, roundType: removed.roundType },
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.json({ success: true, data: { deleted: true, id: removed.id } });
  }),

  toggleActive: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const isActive = Boolean(req.body?.isActive);
    const data = await questionsService.toggleActive(String(req.params.id), isActive);
    res.json({ success: true, data });
  }),

  bulkImportJson: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await questionsService.bulkImportJson(req.body.questions, req.user?.sub);
    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'QUESTION_BULK_IMPORT_JSON',
      resourceType: 'Question',
      after: { importedCount: result.importedCount },
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ success: true, data: result });
  }),

  bulkImportCsv: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const csvText = req.file
      ? req.file.buffer.toString('utf8')
      : (req.body?.csvText as string | undefined);
    if (!csvText) {
      throw new AppError('Provide a CSV file or csvText payload', 400, 'CSV_MISSING');
    }
    const result = await questionsService.bulkImportCsv(csvText, req.user?.sub, {
      orgId: typeof req.body?.orgId === 'string' ? req.body.orgId : undefined,
      departmentId: typeof req.body?.departmentId === 'string' ? req.body.departmentId : undefined,
      batchId: typeof req.body?.batchId === 'string' ? req.body.batchId : undefined,
    });
    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'QUESTION_BULK_IMPORT_CSV',
      resourceType: 'Question',
      after: result as unknown as Record<string, unknown>,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ success: true, data: result });
  }),
};

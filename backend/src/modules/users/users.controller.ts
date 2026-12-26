import { Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth.middleware';
import { AppError } from '../../utils/AppError';
import { asyncHandler } from '../../utils/asyncHandler';
import { auditService } from '../audit/audit.service';
import { usersService } from './users.service';

export const usersController = {
  getProfile: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const profile = await usersService.getProfile(req.user!.sub);
    res.json({ success: true, data: profile });
  }),

  updateProfile: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const profile = await usersService.updateProfile(req.user!.sub, req.body);
    res.json({
      success: true,
      message: 'Profile updated successfully',
      data: profile,
    });
  }),

  adminListUsers: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await usersService.listUsers(req.query as Record<string, unknown>);
    res.json({ success: true, data: result.items, meta: result.meta });
  }),

  adminCreateUser: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const user = await usersService.adminCreateUser(req.body);
    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'USER_CREATE',
      resourceType: 'User',
      resourceId: user.id,
      after: user as unknown as Record<string, unknown>,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ success: true, data: user });
  }),

  adminUpdateUser: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { before, after } = await usersService.adminUpdateUser(String(req.params.id), req.body);
    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'USER_UPDATE',
      resourceType: 'User',
      resourceId: after.id,
      before: before as unknown as Record<string, unknown>,
      after: after as unknown as Record<string, unknown>,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.json({ success: true, data: after });
  }),

  adminDeleteUser: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const deleted = await usersService.adminDeleteUser(String(req.params.id), req.user!.sub);
    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'USER_DELETE',
      resourceType: 'User',
      resourceId: deleted.id,
      before: deleted as unknown as Record<string, unknown>,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.json({ success: true, message: 'User deleted', data: deleted });
  }),

  adminBulkImport: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const csvText = req.file
      ? req.file.buffer.toString('utf8')
      : (req.body?.csvText as string | undefined);
    if (!csvText) {
      throw new AppError('Provide a CSV file or csvText payload', 400, 'CSV_MISSING');
    }

    const summary = await usersService.bulkImportFromCsv(csvText, {
      orgId: req.body?.orgId,
      departmentId: req.body?.departmentId,
      batchId: req.body?.batchId,
    });

    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'USER_BULK_IMPORT',
      resourceType: 'User',
      after: summary as unknown as Record<string, unknown>,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });

    res.status(201).json({ success: true, data: summary });
  }),

  facultyImportBatchStudents: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const csvText = req.file
      ? req.file.buffer.toString('utf8')
      : (req.body?.csvText as string | undefined);
    if (!csvText) {
      throw new AppError('Provide a CSV file or csvText payload', 400, 'CSV_MISSING');
    }

    const summary = await usersService.facultyImportBatchStudents(
      req.user!.sub,
      String(req.params.batchId),
      csvText
    );
    res.status(201).json({ success: true, data: summary });
  }),
};

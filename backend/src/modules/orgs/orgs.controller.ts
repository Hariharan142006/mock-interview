import { Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth.middleware';
import { asyncHandler } from '../../utils/asyncHandler';
import { auditService } from '../audit/audit.service';
import { orgsService } from './orgs.service';

export const orgsController = {
  listOrganizations: asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const data = await orgsService.listOrganizations();
    res.json({ success: true, data });
  }),

  createOrganization: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await orgsService.createOrganization(req.body);
    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'ORG_CREATE',
      resourceType: 'Organization',
      resourceId: data.id,
      after: data as unknown as Record<string, unknown>,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ success: true, data });
  }),

  updateOrganization: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { before, after } = await orgsService.updateOrganization(String(req.params.id), req.body);
    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'ORG_UPDATE',
      resourceType: 'Organization',
      resourceId: after.id,
      before: before as unknown as Record<string, unknown>,
      after: after as unknown as Record<string, unknown>,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.json({ success: true, data: after });
  }),

  listDepartments: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const orgId = typeof req.query.orgId === 'string' ? req.query.orgId : undefined;
    const data = await orgsService.listDepartments(orgId);
    res.json({ success: true, data });
  }),

  createDepartment: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await orgsService.createDepartment(req.body);
    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'DEPARTMENT_CREATE',
      resourceType: 'Department',
      resourceId: data.id,
      after: data as unknown as Record<string, unknown>,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ success: true, data });
  }),

  listBatches: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await orgsService.listBatches({
      orgId: typeof req.query.orgId === 'string' ? req.query.orgId : undefined,
      departmentId: typeof req.query.departmentId === 'string' ? req.query.departmentId : undefined,
    });
    res.json({ success: true, data });
  }),

  createBatch: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await orgsService.createBatch(req.body);
    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'BATCH_CREATE',
      resourceType: 'Batch',
      resourceId: data.id,
      after: data as unknown as Record<string, unknown>,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ success: true, data });
  }),

  updateBatchEvaluators: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { before, after } = await orgsService.updateBatchEvaluators(String(req.params.id), req.body);
    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'BATCH_EVALUATORS_UPDATE',
      resourceType: 'Batch',
      resourceId: after.id,
      before: before as unknown as Record<string, unknown>,
      after: after as unknown as Record<string, unknown>,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.json({ success: true, data: after });
  }),

  listFacultyBatches: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await orgsService.listBatches({ facultyId: req.user!.sub });
    res.json({ success: true, data });
  }),

  getFacultyBatchStudentsMonitor: asyncHandler(
    async (req: AuthenticatedRequest, res: Response) => {
      const data = await orgsService.getFacultyBatchStudentsMonitor(
        req.user!.sub,
        String(req.params.batchId)
      );
      res.json({ success: true, data });
    }
  ),

  createFacultyBatch: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await orgsService.createBatchAsFaculty(req.user!.sub, req.body);
    res.status(201).json({ success: true, data });
  }),

  deleteOrganization: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const deleted = await orgsService.deleteOrganization(String(req.params.id));
    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'ORG_DELETE',
      resourceType: 'Organization',
      resourceId: deleted.id,
      before: deleted as unknown as Record<string, unknown>,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.json({ success: true, data: deleted });
  }),

  updateDepartment: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { before, after } = await orgsService.updateDepartment(String(req.params.id), req.body);
    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'DEPARTMENT_UPDATE',
      resourceType: 'Department',
      resourceId: after.id,
      before: before as unknown as Record<string, unknown>,
      after: after as unknown as Record<string, unknown>,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.json({ success: true, data: after });
  }),

  deleteDepartment: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const deleted = await orgsService.deleteDepartment(String(req.params.id));
    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'DEPARTMENT_DELETE',
      resourceType: 'Department',
      resourceId: deleted.id,
      before: deleted as unknown as Record<string, unknown>,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.json({ success: true, data: deleted });
  }),

  updateBatch: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { before, after } = await orgsService.updateBatch(String(req.params.id), req.body);
    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'BATCH_UPDATE',
      resourceType: 'Batch',
      resourceId: after.id,
      before: before as unknown as Record<string, unknown>,
      after: after as unknown as Record<string, unknown>,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.json({ success: true, data: after });
  }),

  deleteBatch: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const deleted = await orgsService.deleteBatch(String(req.params.id));
    await auditService.record({
      actorId: req.user?.sub,
      actorRole: req.user?.role,
      action: 'BATCH_DELETE',
      resourceType: 'Batch',
      resourceId: deleted.id,
      before: deleted as unknown as Record<string, unknown>,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.json({ success: true, data: deleted });
  }),
};

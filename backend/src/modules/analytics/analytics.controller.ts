import { Response } from 'express';
import { UserRole } from '@mock/types';
import { AuthenticatedRequest } from '../../middleware/auth.middleware';
import { buildAdminExcelReport, buildFacultyBatchExcel } from '../../services/excel.service';
import { pdfService } from '../../services/pdf.service';
import { asyncHandler } from '../../utils/asyncHandler';
import { analyticsService } from './analytics.service';

export const analyticsController = {
  studentDashboard: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await analyticsService.getStudentDashboard(req.user!.sub);
    res.json({ success: true, data });
  }),

  leaderboard: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const scopeRaw = String(req.query.scope ?? 'batch');
    const scope =
      scopeRaw === 'department' || scopeRaw === 'college' ? scopeRaw : 'batch';
    const data = await analyticsService.getLeaderboard(req.user!.sub, scope);
    res.json({ success: true, data });
  }),

  facultyBatch: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const facultyScopeId =
      req.user!.role === UserRole.FACULTY ? req.user!.sub : undefined;
    const data = await analyticsService.getFacultyBatchAnalytics(
      String(req.params.batchId),
      facultyScopeId
    );
    res.json({ success: true, data });
  }),

  facultySubmissions: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = await analyticsService.listFacultySubmissions(
      req.user!.sub,
      req.query as Record<string, unknown>
    );
    res.json({ success: true, data });
  }),

  adminOverview: asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const data = await analyticsService.getAdminOverview();
    res.json({ success: true, data });
  }),

  exportStudentScorecardPdf: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const isPrivileged =
      req.user!.role === UserRole.FACULTY || req.user!.role === UserRole.SUPER_ADMIN;
    const payload = await analyticsService.getStudentScorecardPayload(
      String(req.params.attemptId),
      req.user!.sub,
      isPrivileged
    );
    const pdfBuffer = await pdfService.buildStudentScorecardPdf(payload);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="scorecard-${String(req.params.attemptId)}.pdf"`
    );
    res.send(pdfBuffer);
  }),

  exportFacultyBatchExcel: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const facultyScopeId =
      req.user!.role === UserRole.FACULTY ? req.user!.sub : undefined;
    const analytics = await analyticsService.getFacultyBatchAnalytics(
      String(req.params.batchId),
      facultyScopeId
    );
    const buf = await buildFacultyBatchExcel(analytics);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="batch-${analytics.batchName}-report.xlsx"`
    );
    res.send(buf);
  }),

  exportFacultyBatchPdf: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const facultyScopeId =
      req.user!.role === UserRole.FACULTY ? req.user!.sub : undefined;
    const analytics = await analyticsService.getFacultyBatchAnalytics(
      String(req.params.batchId),
      facultyScopeId
    );
    const buf = await pdfService.buildFacultyBatchPdf(analytics);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="batch-${analytics.batchName}-report.pdf"`
    );
    res.send(buf);
  }),

  exportAdminReport: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const format = String(req.query.format ?? 'csv').toLowerCase();
    const overview = await analyticsService.getAdminOverview();

    if (format === 'pdf') {
      const buf = await pdfService.buildAdminReportPdf(overview);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="platform-report.pdf"');
      res.send(buf);
      return;
    }

    if (format === 'excel' || format === 'xlsx') {
      const buf = await buildAdminExcelReport(overview);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', 'attachment; filename="platform-report.xlsx"');
      res.send(buf);
      return;
    }

    const lines = [
      'Round,Average %,Attempts',
      ...overview.roundAverages.map((r) => `"R${r.roundType} - ${r.round}",${r.avgPct},${r.attempts}`),
    ];
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="platform-report.csv"');
    res.send(lines.join('\n'));
  }),
};

import { Router } from 'express';
import { PortalType, UserRole } from '@mock/types';
import { authenticate } from '../../middleware/auth.middleware';
import { authorizePortal, authorizeRoles } from '../../middleware/rbac.middleware';
import { analyticsController } from './analytics.controller';

export const analyticsRouter = Router();

analyticsRouter.use(authenticate);

// Student analytics & leaderboards
analyticsRouter.get(
  '/student/dashboard',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.STUDENT),
  analyticsController.studentDashboard
);
analyticsRouter.get(
  '/leaderboard',
  authorizePortal(PortalType.CANDIDATE),
  analyticsController.leaderboard
);

// Faculty analytics & submission review
analyticsRouter.get(
  '/faculty/batch/:batchId',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.FACULTY),
  analyticsController.facultyBatch
);
analyticsRouter.get(
  '/faculty/submissions',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.FACULTY),
  analyticsController.facultySubmissions
);

// Super Admin analytics
analyticsRouter.get(
  '/admin/overview',
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  analyticsController.adminOverview
);

// Reports (PDF / Excel / CSV)
analyticsRouter.get(
  '/reports/student-scorecard/:attemptId/pdf',
  analyticsController.exportStudentScorecardPdf
);
analyticsRouter.get(
  '/reports/faculty-batch/:batchId/excel',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.FACULTY),
  analyticsController.exportFacultyBatchExcel
);
analyticsRouter.get(
  '/reports/faculty-batch/:batchId/pdf',
  authorizePortal(PortalType.CANDIDATE),
  authorizeRoles(UserRole.FACULTY),
  analyticsController.exportFacultyBatchPdf
);
analyticsRouter.get(
  '/reports/admin/export',
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN),
  analyticsController.exportAdminReport
);

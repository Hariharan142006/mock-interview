import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from './auth.middleware';
import { auditService } from '../modules/audit/audit.service';
import { logger } from '../config/logger';

export function recordAuditOnSuccess(action: string, resourceType: string) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    res.on('finish', () => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        auditService
          .record({
            actorId: req.user?.sub,
            actorRole: req.user?.role,
            action,
            resourceType,
            resourceId: typeof req.params?.id === 'string' ? req.params.id : undefined,
            ip: req.ip,
            userAgent: req.get('user-agent'),
          })
          .catch((err) => {
            logger.error('Failed to record audit log', {
              error: err instanceof Error ? err.message : String(err),
            });
          });
      }
    });
    next();
  };
}

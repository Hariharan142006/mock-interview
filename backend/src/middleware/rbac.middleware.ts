import { NextFunction, Response } from 'express';
import { PortalType, UserRole } from '@mock/types';
import { AppError } from '../utils/AppError';
import { AuthenticatedRequest } from './auth.middleware';

export function authorizeRoles(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError('Insufficient role permissions', 403, 'FORBIDDEN_ROLE'));
      return;
    }
    next();
  };
}

export function authorizePortal(requiredPortal: PortalType) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
      return;
    }
    if (req.user.portal !== requiredPortal) {
      next(
        new AppError(
          `Access denied for ${req.user.portal} token on ${requiredPortal} endpoint`,
          403,
          'FORBIDDEN_PORTAL'
        )
      );
      return;
    }
    next();
  };
}

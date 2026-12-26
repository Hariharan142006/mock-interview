import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { JwtAccessPayload } from '@mock/types';
import { env } from '../config/env';
import { isValidObjectId, prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';

export interface AuthenticatedRequest extends Request {
  user?: JwtAccessPayload;
}

export async function authenticate(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    if (!token) {
      throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
    }

    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as JwtAccessPayload;
    if (!isValidObjectId(decoded.sub)) {
      throw new AppError('Account is inactive or no longer exists', 401, 'ACCOUNT_INACTIVE');
    }

    const userRecord = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: { isActive: true, role: true },
    });

    if (!userRecord || !userRecord.isActive) {
      throw new AppError('Account is inactive or no longer exists', 401, 'ACCOUNT_INACTIVE');
    }

    req.user = decoded;
    next();
  } catch (err) {
    if (err instanceof AppError) {
      next(err);
      return;
    }
    next(new AppError('Invalid or expired access token', 401, 'INVALID_TOKEN'));
  }
}

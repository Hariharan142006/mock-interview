import { Request } from 'express';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { JwtAccessPayload } from '@mock/types';
import { env } from '../config/env';

function resolveRateLimitKey(req: Request): string {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    const token = header.slice('Bearer '.length).trim();
    try {
      const payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as JwtAccessPayload;
      if (payload?.sub) {
        return `user:${payload.sub}`;
      }
    } catch {
      // Fall back to IP if token is invalid/expired
    }
  }
  return `ip:${req.ip ?? 'unknown'}`;
}

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 1000 : 25,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const email = String((req.body as Record<string, unknown> | undefined)?.email ?? '')
      .trim()
      .toLowerCase();
    return email ? `${req.ip ?? 'unknown'}:${email}` : `${req.ip ?? 'unknown'}`;
  },
  message: {
    success: false,
    message: 'Too many failed authentication attempts, please try again later.',
    code: 'RATE_LIMITED',
  },
});

export const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: env.NODE_ENV === 'test' ? 5000 : 600,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: resolveRateLimitKey,
  skip: (req) => req.path === '/health' || req.path === '/api/v1/health',
  message: {
    success: false,
    message: 'Rate limit exceeded. Please slow down.',
    code: 'RATE_LIMITED',
  },
});

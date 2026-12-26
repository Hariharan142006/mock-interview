import { CorsOptions } from 'cors';
import { AppError } from '../utils/AppError';
import { env } from './env';

const allowedOrigins = new Set([env.CANDIDATE_ORIGIN, env.ADMIN_ORIGIN]);

export const corsOptions: CorsOptions = {
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) {
      callback(null, true);
      return;
    }
    callback(new AppError(`Origin ${origin} is not allowed by CORS`, 403, 'CORS_ORIGIN_FORBIDDEN'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Portal'],
};

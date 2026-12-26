import express, { Express } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { corsOptions } from './config/cors';
import { env } from './config/env';
import { errorHandler } from './middleware/error.middleware';
import { apiRateLimiter } from './middleware/rateLimit.middleware';
import { aiCodingRouter } from './modules/ai-coding/ai-coding.routes';
import { analyticsRouter } from './modules/analytics/analytics.routes';
import { assignmentsRouter } from './modules/assignments/assignments.routes';
import { attemptsRouter } from './modules/attempts/attempts.routes';
import { auditRouter } from './modules/audit/audit.routes';
import { authRouter } from './modules/auth/auth.routes';
import { configsRouter } from './modules/configs/configs.routes';
import { evaluationsRouter } from './modules/evaluations/evaluations.routes';
import { gdRouter } from './modules/gd/gd.routes';
import { mediaRouter } from './modules/media/media.routes';
import { orgsRouter } from './modules/orgs/orgs.routes';
import { proctoringRouter } from './modules/proctoring/proctoring.routes';
import { questionsRouter } from './modules/questions/questions.routes';
import { usersRouter } from './modules/users/users.routes';
import { AppError } from './utils/AppError';

export function createApp(): Express {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors(corsOptions));
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  if (env.NODE_ENV !== 'test') {
    app.use(morgan('dev'));
  }

  app.get('/api/v1/health', (_req, res) => {
    res.json({
      success: true,
      data: {
        status: 'ok',
        service: 'mock-interview-backend',
        timestamp: new Date().toISOString(),
      },
    });
  });

  app.use('/api/v1', apiRateLimiter);

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/users', usersRouter);
  app.use('/api/v1/orgs', orgsRouter);
  app.use('/api/v1/questions', questionsRouter);
  app.use('/api/v1/configs', configsRouter);
  app.use('/api/v1/assignments', assignmentsRouter);
  app.use('/api/v1/attempts', attemptsRouter);
  app.use('/api/v1/evaluations', evaluationsRouter);
  app.use('/api/v1/ai-coding', aiCodingRouter);
  app.use('/api/v1/gd', gdRouter);
  app.use('/api/v1/proctoring', proctoringRouter);
  app.use('/api/v1/analytics', analyticsRouter);
  app.use('/api/v1/media', mediaRouter);
  app.use('/api/v1/audit', auditRouter);

  app.use((_req, _res, next) => {
    next(new AppError('Route not found', 404, 'NOT_FOUND'));
  });

  app.use(errorHandler);

  return app;
}

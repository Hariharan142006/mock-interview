import { Prisma } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { logger } from '../config/logger';
import { AppError } from '../utils/AppError';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      code: err.code,
      ...(err.details ? { details: err.details } : {}),
    });
    return;
  }

  // Express body-parser malformed JSON & payload size limits (F10)
  const bodyErr = err as { type?: string; status?: number; statusCode?: number } | null;
  if (
    err instanceof SyntaxError &&
    (bodyErr?.type === 'entity.parse.failed' || bodyErr?.status === 400)
  ) {
    res.status(400).json({
      success: false,
      message: 'Malformed JSON request body',
      code: 'INVALID_JSON',
    });
    return;
  }

  if (bodyErr?.type === 'entity.too.large' || bodyErr?.status === 413 || bodyErr?.statusCode === 413) {
    res.status(413).json({
      success: false,
      message: 'Request payload exceeds maximum allowed size',
      code: 'PAYLOAD_TOO_LARGE',
    });
    return;
  }

  // Multer upload limits & validation errors (F10)
  if (err instanceof multer.MulterError || (err as { name?: string } | null)?.name === 'MulterError') {
    const mErr = err as multer.MulterError;
    if (mErr.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({
        success: false,
        message: 'Uploaded file exceeds the maximum allowed size limit',
        code: 'PAYLOAD_TOO_LARGE',
      });
      return;
    }
    res.status(400).json({
      success: false,
      message: mErr.message || 'Invalid multipart file upload',
      code: 'UPLOAD_ERROR',
    });
    return;
  }

  if (err instanceof Prisma.PrismaClientValidationError) {
    res.status(400).json({
      success: false,
      message: 'Database validation failed',
      code: 'PRISMA_VALIDATION_ERROR',
    });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      res.status(409).json({
        success: false,
        message: 'Duplicate resource conflict',
        code: 'DUPLICATE_KEY',
      });
      return;
    }

    if (err.code === 'P2023') {
      res.status(400).json({
        success: false,
        message: 'Malformed identifier format',
        code: 'INVALID_ID',
      });
      return;
    }

    if (err.code === 'P2025') {
      res.status(404).json({
        success: false,
        message: 'Resource not found',
        code: 'NOT_FOUND',
      });
      return;
    }

    if (err.code === 'P2031') {
      res.status(503).json({
        success: false,
        message:
          'MongoDB must be configured as a replica set (e.g. single-node rs0) for Prisma writes.',
        code: 'MONGODB_REPLICA_SET_REQUIRED',
      });
      return;
    }
  }

  logger.error('Unhandled server error', {
    error: err instanceof Error ? err.message : String(err),
  });

  res.status(500).json({
    success: false,
    message: 'Internal server error',
    code: 'INTERNAL_ERROR',
  });
}

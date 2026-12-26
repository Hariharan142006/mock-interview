import { MediaAsset } from '@prisma/client';
import fs from 'fs';
import { Response } from 'express';
import { JwtAccessPayload, MediaCategory, UserRole } from '@mock/types';
import { isValidObjectId, prisma } from '../../config/prisma';
import { AuthenticatedRequest } from '../../middleware/auth.middleware';
import { storageService } from '../../services/storage.service';
import { AppError } from '../../utils/AppError';
import { asyncHandler } from '../../utils/asyncHandler';
import { toMediaAssetDTO } from '../../utils/prisma-mappers';

const VALID_CATEGORIES: MediaCategory[] = [
  'LISTENING_AUDIO',
  'SPEAKING_RECORDING',
  'PROMPT_IMAGE',
  'SNAPSHOT',
  'GD_RECORDING',
];

async function assertCanAccessMediaAsset(
  asset: MediaAsset,
  user: JwtAccessPayload
): Promise<void> {
  if (user.role === UserRole.SUPER_ADMIN || asset.ownerId === user.sub) {
    return;
  }

  // Question prompt media: readable by faculty/admins, or by students whose attempt includes the question
  if (asset.category === 'LISTENING_AUDIO' || asset.category === 'PROMPT_IMAGE') {
    if (user.role === UserRole.FACULTY) return;

    const studentAttempts = await prisma.roundAttempt.findMany({
      where: { studentId: user.sub },
      select: { questionIds: true },
    });
    const assignedQIds = Array.from(new Set(studentAttempts.flatMap((a) => a.questionIds)));
    if (assignedQIds.length > 0) {
      const matchingQuestion = await prisma.question.findFirst({
        where: {
          id: { in: assignedQIds },
          OR: [{ audioAssetId: asset.id }, { imageAssetId: asset.id }],
        },
        select: { id: true },
      });
      if (matchingQuestion) return;
    }
    throw new AppError('Access denied to this media asset', 403, 'FORBIDDEN');
  }

  // Student private media (Speaking recordings, Proctoring snapshots, GD recordings):
  // Accessible only by owner, SUPER_ADMIN, or Faculty assigned to the owner's batch / evaluation task
  if (user.role === UserRole.FACULTY) {
    const [evalTask, ownerUser] = await Promise.all([
      prisma.evaluationTask.findFirst({
        where: {
          audioAssetId: asset.id,
          OR: [{ assignedEvaluators: { has: user.sub } }],
        },
        select: { id: true },
      }),
      prisma.user.findUnique({
        where: { id: asset.ownerId },
        select: { batchId: true },
      }),
    ]);

    if (evalTask) return;

    if (ownerUser?.batchId) {
      const assignedBatch = await prisma.batch.findFirst({
        where: {
          id: ownerUser.batchId,
          OR: [{ facultyIds: { has: user.sub } }, { evaluatorIds: { has: user.sub } }],
        },
        select: { id: true },
      });
      if (assignedBatch) return;
    }
  }

  throw new AppError('Access denied to this media asset', 403, 'FORBIDDEN');
}

export const mediaController = {
  upload: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    if (!req.file) {
      throw new AppError('No media file uploaded', 400, 'FILE_MISSING');
    }

    const rawCategory = (req.body?.category as string | undefined) ?? 'LISTENING_AUDIO';
    if (!VALID_CATEGORIES.includes(rawCategory as MediaCategory)) {
      throw new AppError('Invalid media category', 400, 'INVALID_MEDIA_CATEGORY');
    }
    const category = rawCategory as MediaCategory;

    if (
      (category === 'LISTENING_AUDIO' || category === 'PROMPT_IMAGE') &&
      req.user?.role !== UserRole.SUPER_ADMIN &&
      req.user?.role !== UserRole.FACULTY
    ) {
      throw new AppError(
        'Only Super Admin or Faculty can upload question prompt media',
        403,
        'FORBIDDEN'
      );
    }

    const { storageKey } = await storageService.saveBuffer(
      category.toLowerCase(),
      req.file.originalname,
      req.file.buffer
    );

    const asset = await prisma.mediaAsset.create({
      data: {
        ownerId: req.user!.sub,
        category,
        mimeType: req.file.mimetype,
        originalName: req.file.originalname,
        sizeBytes: req.file.size,
        storageKey,
      },
    });

    res.status(201).json({
      success: true,
      data: toMediaAssetDTO(asset),
    });
  }),

  getById: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    if (!isValidObjectId(req.params.id)) {
      throw new AppError('Media asset not found', 404, 'MEDIA_NOT_FOUND');
    }
    const asset = await prisma.mediaAsset.findUnique({ where: { id: req.params.id } });
    if (!asset) {
      throw new AppError('Media asset not found', 404, 'MEDIA_NOT_FOUND');
    }
    await assertCanAccessMediaAsset(asset, req.user!);

    res.json({
      success: true,
      data: toMediaAssetDTO(asset),
    });
  }),

  stream: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    if (!isValidObjectId(req.params.id)) {
      throw new AppError('Media asset not found', 404, 'MEDIA_NOT_FOUND');
    }
    const asset = await prisma.mediaAsset.findUnique({ where: { id: req.params.id } });
    if (!asset) {
      throw new AppError('Media asset not found', 404, 'MEDIA_NOT_FOUND');
    }
    await assertCanAccessMediaAsset(asset, req.user!);

    const filePath = storageService.resolveKey(asset.storageKey);
    if (!fs.existsSync(filePath)) {
      throw new AppError('Media file missing on storage', 404, 'MEDIA_FILE_MISSING');
    }

    const stat = fs.statSync(filePath);
    const range = req.headers.range;

    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
      if (!match || (match[1] === '' && match[2] === '')) {
        res.status(416).set('Content-Range', `bytes */${stat.size}`).end();
        return;
      }

      let start: number;
      let end: number;
      if (match[1] === '') {
        // Suffix byte-range: bytes=-<suffixLength>
        const suffixLength = Number(match[2]);
        if (!Number.isFinite(suffixLength) || suffixLength <= 0 || stat.size === 0) {
          res.status(416).set('Content-Range', `bytes */${stat.size}`).end();
          return;
        }
        start = Math.max(0, stat.size - suffixLength);
        end = stat.size - 1;
      } else {
        start = Number(match[1]);
        end = match[2] !== '' ? Number(match[2]) : stat.size - 1;
      }

      if (
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start < 0 ||
        start >= stat.size ||
        end < start
      ) {
        res.status(416).set('Content-Range', `bytes */${stat.size}`).end();
        return;
      }

      end = Math.min(end, stat.size - 1);
      const chunkSize = end - start + 1;

      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': asset.mimeType,
      });
      const stream = fs.createReadStream(filePath, { start, end });
      stream.on('error', () => {
        if (!res.headersSent) res.status(500).end();
        else res.end();
      });
      stream.pipe(res);
      return;
    }

    res.writeHead(200, {
      'Content-Length': stat.size,
      'Content-Type': asset.mimeType,
    });
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
      else res.end();
    });
    stream.pipe(res);
  }),
};

import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { mediaUpload } from '../../middleware/upload.middleware';
import { mediaController } from './media.controller';

export const mediaRouter = Router();

mediaRouter.post('/upload', authenticate, mediaUpload.single('file'), mediaController.upload);
mediaRouter.get('/:id', authenticate, mediaController.getById);
mediaRouter.get('/:id/stream', authenticate, mediaController.stream);

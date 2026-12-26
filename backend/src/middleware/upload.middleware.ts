import multer from 'multer';
import { AppError } from '../utils/AppError';

const memoryStorage = multer.memoryStorage();

export const csvUpload = multer({
  storage: memoryStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    const ok =
      file.mimetype === 'text/csv' ||
      file.mimetype === 'application/vnd.ms-excel' ||
      file.originalname.toLowerCase().endsWith('.csv');
    if (!ok) {
      cb(new AppError('Only .csv files are accepted', 400, 'INVALID_FILE_TYPE'));
      return;
    }
    cb(null, true);
  },
});

export const mediaUpload = multer({
  storage: memoryStorage,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    const isAllowed =
      file.mimetype.startsWith('audio/') ||
      file.mimetype.startsWith('image/') ||
      file.mimetype.startsWith('video/');
    if (!isAllowed) {
      cb(new AppError('Unsupported media MIME type', 400, 'INVALID_MEDIA_TYPE'));
      return;
    }
    cb(null, true);
  },
});

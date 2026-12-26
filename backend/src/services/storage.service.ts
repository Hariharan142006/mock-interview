import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';

const UPLOAD_ROOT = path.resolve(process.cwd(), 'uploads');

export const storageService = {
  async ensureDir(subDir: string): Promise<string> {
    const target = path.resolve(UPLOAD_ROOT, subDir);
    if (!target.startsWith(UPLOAD_ROOT)) {
      throw new Error('Invalid storage path');
    }
    await fs.mkdir(target, { recursive: true });
    return target;
  },

  async saveBuffer(
    subDir: string,
    originalName: string,
    buffer: Buffer
  ): Promise<{ storageKey: string; absolutePath: string }> {
    const dir = await this.ensureDir(subDir);
    const ext = path.extname(originalName).toLowerCase().replace(/[^a-z0-9.]/g, '');
    const filename = `${Date.now()}-${crypto.randomUUID()}${ext}`;
    const absolutePath = path.join(dir, filename);
    await fs.writeFile(absolutePath, buffer);
    return {
      storageKey: `${subDir}/${filename}`,
      absolutePath,
    };
  },

  resolveKey(storageKey: string): string {
    const resolved = path.resolve(UPLOAD_ROOT, storageKey);
    if (!resolved.startsWith(UPLOAD_ROOT)) {
      throw new Error('Invalid storage key');
    }
    return resolved;
  },
};

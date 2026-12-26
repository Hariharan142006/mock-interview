import crypto from 'crypto';
import { env } from '../config/env';

function getMasterKey(): Buffer {
  const secret = process.env.AI_ENCRYPTION_SECRET || env.JWT_ACCESS_SECRET;
  return crypto.createHash('sha256').update(secret).digest();
}

export const cryptoService = {
  encryptSecret(plaintext: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', getMasterKey(), iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
  },

  decryptSecret(ciphertext: string): string {
    const parts = ciphertext.split(':');
    if (parts.length !== 3) {
      throw new Error('Invalid encrypted secret format');
    }
    const [ivHex, tagHex, dataHex] = parts;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getMasterKey(),
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  },

  maskApiKey(rawKey?: string): string {
    if (!rawKey) return '';
    if (rawKey.length <= 8) return '****';
    return `${rawKey.slice(0, 4)}...${rawKey.slice(-4)}`;
  },
};

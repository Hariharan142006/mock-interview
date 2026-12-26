import crypto from 'crypto';
import { PrismaClient } from '@prisma/client';
import { env } from './env';

let activeUrl = env.DATABASE_URL;
let clientInstance: PrismaClient | null = null;

function createPrismaClient(url: string): PrismaClient {
  return new PrismaClient({
    datasources: {
      db: { url },
    },
    log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });
}

export function getPrismaClient(): PrismaClient {
  if (!clientInstance) {
    clientInstance = createPrismaClient(activeUrl);
  }
  return clientInstance;
}

export async function setPrismaDatasourceUrl(url: string): Promise<PrismaClient> {
  if (clientInstance && activeUrl === url) {
    return clientInstance;
  }
  if (clientInstance) {
    await clientInstance.$disconnect().catch(() => {});
  }
  activeUrl = url;
  process.env.DATABASE_URL = url;
  clientInstance = createPrismaClient(url);
  return clientInstance;
}

export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getPrismaClient();
    const value = Reflect.get(client, prop, client);
    if (typeof value === 'function') {
      return value.bind(client);
    }
    return value;
  },
});

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

export function isValidObjectId(value: unknown): value is string {
  return typeof value === 'string' && OBJECT_ID_REGEX.test(value);
}

export function generateObjectId(): string {
  const timestamp = Math.floor(Date.now() / 1000)
    .toString(16)
    .padStart(8, '0');
  const random = crypto.randomBytes(8).toString('hex');
  return `${timestamp}${random}`;
}

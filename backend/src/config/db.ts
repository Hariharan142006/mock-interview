import { env } from './env';
import { logger } from './logger';
import { getPrismaClient, setPrismaDatasourceUrl } from './prisma';

function withDatabaseName(uri: string, fallbackDb = 'mock_interview_platform'): string {
  try {
    const parsed = new URL(uri);
    if (!parsed.pathname || parsed.pathname === '/') {
      parsed.pathname = `/${fallbackDb}`;
    }
    return parsed.toString();
  } catch {
    return uri;
  }
}

export async function connectDatabase(uri = env.DATABASE_URL): Promise<void> {
  const normalizedUri = withDatabaseName(uri);
  process.env.DATABASE_URL = normalizedUri;
  const client = await setPrismaDatasourceUrl(normalizedUri);
  await client.$connect();

  try {
    const hello = (await client.$runCommandRaw({ hello: 1 })) as { setName?: string };
    if (!hello?.setName) {
      logger.warn(
        'MongoDB is running in standalone mode without a replica set. Prisma write operations require a single-node replica set (e.g. replSetName: "rs0"). See README.md for setup steps.'
      );
    }
  } catch {
    // Ignore topology probe errors on restricted/mocked servers
  }

  logger.info('Connected to MongoDB via Prisma');
}

export async function disconnectDatabase(): Promise<void> {
  await getPrismaClient().$disconnect();
  logger.info('Disconnected from MongoDB via Prisma');
}

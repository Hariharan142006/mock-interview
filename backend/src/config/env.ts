import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/mock_interview_platform'),
  DATABASE_URL: z.string().min(1).optional(),
  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default('dev-only-access-secret-change-in-production-32chars'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('dev-only-refresh-secret-change-in-production-32chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_DAYS: z.coerce.number().int().positive().default(7),
  CANDIDATE_ORIGIN: z.string().default('http://localhost:3000'),
  ADMIN_ORIGIN: z.string().default('http://localhost:3001'),
  LIVEKIT_URL: z.string().default('ws://localhost:7880'),
  LIVEKIT_API_KEY: z.string().default('devkey'),
  LIVEKIT_API_SECRET: z.string().default('secret_dev_livekit_key_minimum_32_chars'),
  COMPILER_MODE: z.enum(['auto', 'docker', 'local']).default('auto'),
  INITIAL_ADMIN_PASSWORD: z.string().min(8).optional(),
});

const INSECURE_DEFAULTS = new Set([
  'dev-only-access-secret-change-in-production-32chars',
  'dev-only-refresh-secret-change-in-production-32chars',
  'change-me-access-secret-min-32-chars-dev-only',
  'change-me-refresh-secret-min-32-chars-dev-only',
  'devkey',
  'secret_dev_livekit_key_minimum_32_chars',
]);

export function validateProductionSecrets(config: {
  NODE_ENV: string;
  JWT_ACCESS_SECRET: string;
  JWT_REFRESH_SECRET: string;
  LIVEKIT_API_KEY: string;
  LIVEKIT_API_SECRET: string;
}): void {
  if (config.NODE_ENV !== 'production') return;

  const secretFields: Array<[string, string]> = [
    ['JWT_ACCESS_SECRET', config.JWT_ACCESS_SECRET],
    ['JWT_REFRESH_SECRET', config.JWT_REFRESH_SECRET],
    ['LIVEKIT_API_KEY', config.LIVEKIT_API_KEY],
    ['LIVEKIT_API_SECRET', config.LIVEKIT_API_SECRET],
  ];

  const bad = secretFields
    .filter(([, val]) => !val || INSECURE_DEFAULTS.has(val) || /change-me|dev-only/i.test(val))
    .map(([name]) => name);

  if (bad.length > 0) {
    throw new Error(
      `Refusing to start in production with missing or default placeholder secrets: ${bad.join(', ')}`
    );
  }
}

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const resolvedData = {
  ...parsed.data,
  DATABASE_URL: parsed.data.DATABASE_URL || parsed.data.MONGODB_URI,
};

try {
  validateProductionSecrets(resolvedData);
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
}

if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = resolvedData.DATABASE_URL;
}

export const env = resolvedData;

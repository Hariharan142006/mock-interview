import crypto from 'crypto';
import { prisma } from '../config/prisma';

const LOCK_COLLECTION = 'attempt_locks';

function isDuplicateLockError(res: Record<string, unknown>, err?: unknown): boolean {
  if (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/E11000|duplicate key/i.test(msg)) return true;
  }
  const writeErrors = res.writeErrors as Array<{ code?: number; errmsg?: string }> | undefined;
  return Array.isArray(writeErrors) && writeErrors.some((w) => w.code === 11000);
}

/**
 * Acquires a mutually exclusive lock keyed in MongoDB (`attempt_locks._id`) so concurrent
 * requests on the same student/attempt serialize safely without altering Prisma schemas.
 */
export async function withDbLock<T>(
  lockKey: string,
  fn: () => Promise<T>,
  options: { ttlMs?: number; maxWaitMs?: number; pollMs?: number } = {}
): Promise<T> {
  const ttlMs = options.ttlMs ?? 15_000;
  const maxWaitMs = options.maxWaitMs ?? 8_000;
  const pollMs = options.pollMs ?? 20;
  const token = crypto.randomUUID();
  const deadline = Date.now() + maxWaitMs;
  let acquired = false;

  while (!acquired) {
    const now = Date.now();
    await prisma
      .$runCommandRaw({
        delete: LOCK_COLLECTION,
        deletes: [{ q: { _id: lockKey, expiresAtMs: { $lt: now } }, limit: 1 }],
      })
      .catch(() => undefined);

    let insertRes: Record<string, unknown> = {};
    let insertErr: unknown;
    try {
      insertRes = (await prisma.$runCommandRaw({
        insert: LOCK_COLLECTION,
        documents: [{ _id: lockKey, token, expiresAtMs: now + ttlMs }],
      })) as Record<string, unknown>;
    } catch (err) {
      insertErr = err;
    }

    if (!insertErr && !isDuplicateLockError(insertRes) && Number(insertRes.n ?? 0) === 1) {
      acquired = true;
      break;
    }

    if (!isDuplicateLockError(insertRes, insertErr) && insertErr) {
      throw insertErr;
    }

    if (Date.now() >= deadline) {
      throw new Error(`Timed out waiting for distributed lock: ${lockKey}`);
    }
    await new Promise((r) => setTimeout(r, pollMs));
  }

  try {
    return await fn();
  } finally {
    await prisma
      .$runCommandRaw({
        delete: LOCK_COLLECTION,
        deletes: [{ q: { _id: lockKey, token }, limit: 1 }],
      })
      .catch(() => undefined);
  }
}

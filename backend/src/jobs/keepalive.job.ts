import { env, resolveKeepAliveUrls } from '../config/env';
import { logger } from '../config/logger';

let keepAliveTimer: NodeJS.Timeout | null = null;
let pinging = false;

export interface KeepAlivePingResult {
  url: string;
  ok: boolean;
  status?: number;
  error?: string;
}

export async function pingKeepAliveTargets(
  urls: string[],
  timeoutMs = 10_000
): Promise<KeepAlivePingResult[]> {
  if (urls.length === 0) return [];

  return Promise.all(
    urls.map(async (url): Promise<KeepAlivePingResult> => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(url, {
          method: 'GET',
          headers: { 'user-agent': 'placeprep-keepalive/1.0' },
          signal: controller.signal,
        });
        if (!res.ok) {
          logger.warn('Keep-alive ping returned non-2xx status', {
            url,
            status: res.status,
          });
        }
        return { url, ok: res.ok, status: res.status };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        logger.warn('Keep-alive ping failed', { url, error: message });
        return { url, ok: false, error: message };
      } finally {
        clearTimeout(timeout);
      }
    })
  );
}

export function startKeepAliveJob(
  overrideUrls?: string[],
  intervalMs = env.KEEPALIVE_INTERVAL_MS
): string[] {
  const targets = overrideUrls ?? resolveKeepAliveUrls();
  if (targets.length === 0 || keepAliveTimer) return [];

  const safeInterval = Math.max(30_000, intervalMs);
  logger.info('Starting deployment keep-alive scheduler', {
    intervalMs: safeInterval,
    targets,
  });

  keepAliveTimer = setInterval(async () => {
    if (pinging) return;
    pinging = true;
    try {
      await pingKeepAliveTargets(targets);
    } finally {
      pinging = false;
    }
  }, safeInterval);

  keepAliveTimer.unref?.();
  return targets;
}

export function stopKeepAliveJob(): void {
  if (keepAliveTimer) {
    clearInterval(keepAliveTimer);
    keepAliveTimer = null;
  }
}

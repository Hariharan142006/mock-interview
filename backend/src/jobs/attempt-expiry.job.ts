import { logger } from '../config/logger';
import { attemptsService } from '../modules/attempts/attempts.service';

let timer: NodeJS.Timeout | null = null;
let sweeping = false;

export function startAttemptExpiryJob(intervalMs = 30_000): void {
  if (timer) return;
  timer = setInterval(async () => {
    if (sweeping) return;
    sweeping = true;
    try {
      const count = await attemptsService.sweepExpiredAttempts();
      if (count > 0) {
        logger.info(`Auto-submitted ${count} expired round attempt(s)`);
      }
    } catch (err) {
      logger.error('Attempt expiry sweep failed', {
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      sweeping = false;
    }
  }, intervalMs);
}

export function stopAttemptExpiryJob(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

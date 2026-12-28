import { logger } from '../config/logger';
import { attemptsService } from '../modules/attempts/attempts.service';
import { gdService } from '../modules/gd/gd.service';

let timer: NodeJS.Timeout | null = null;
let sweeping = false;

export function startAttemptExpiryJob(intervalMs = 30_000): void {
  if (timer) return;
  timer = setInterval(async () => {
    if (sweeping) return;
    sweeping = true;
    try {
      const [count, gdCount] = await Promise.all([
        attemptsService.sweepExpiredAttempts(),
        gdService.sweepExpiredPhases(),
      ]);
      if (count > 0) {
        logger.info(`Auto-submitted ${count} expired round attempt(s)`);
      }
      if (gdCount > 0) {
        logger.info(`Auto-advanced ${gdCount} expired GD room phase(s)`);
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

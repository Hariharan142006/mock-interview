/**
 * Formats a duration in seconds as MM:SS or HH:MM:SS.
 */
export function formatDuration(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;

  const pad = (n: number) => n.toString().padStart(2, '0');
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Computes remaining seconds against a server-authoritative ISO expiry timestamp.
 */
export function getRemainingSeconds(expiresAtIso: string, serverOffsetMs = 0): number {
  const expiresAt = new Date(expiresAtIso).getTime();
  const adjustedNow = Date.now() + serverOffsetMs;
  return Math.max(0, Math.floor((expiresAt - adjustedNow) / 1000));
}

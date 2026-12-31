/** Exponential reconnect backoff, capped; attempt is 1-based. */
export function reconnectDelayMs(attempt: number, baseMs = 1000, capMs = 30_000): number {
  const exponent = Math.max(0, Math.min(attempt - 1, 10));
  return Math.min(capMs, baseMs * 2 ** exponent);
}

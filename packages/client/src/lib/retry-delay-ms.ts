/** Mid-stream retry backoff: 1s, 2s, 4s … capped, null = give up. */
export function retryDelayMs(attempt: number, maxAttempts = 5): number | null {
  if (attempt < 0 || attempt >= maxAttempts) return null;
  return Math.min(16_000, 1000 * 2 ** attempt);
}

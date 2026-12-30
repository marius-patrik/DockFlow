/** Capped exponential backoff, deterministic (no RNG): 5,10,20,…≤300s. */
export function backoffSeconds(attempt: number): number {
  const n = Math.max(1, Math.floor(attempt));
  return Math.min(300, 5 * 2 ** (n - 1));
}

import type { RateLimitVerdict } from './landing-automation';

/**
 * Classify a gh/API failure as rate-limited and how long to back
 * off. Honours Retry-After / x-ratelimit-reset when present in the
 * output; secondary (abuse) limits get a longer floor. Callers
 * retry the SAME request/branch — never mint new work to retry.
 */
export function classifyRateLimit(
  output: string,
  attempt = 0,
  nowMs = Date.now(),
): RateLimitVerdict {
  const text = output.toLowerCase();
  const limited =
    /rate limit|secondary rate|abuse detection|too many requests|\b429\b/.test(text) ||
    (/403/.test(text) && /limit|abuse/.test(text));
  if (!limited) return { limited: false, waitMs: 0, reason: '' };
  const retryAfter = /retry-after[:\s]+(\d+)/.exec(text);
  if (retryAfter)
    return { limited: true, waitMs: Number(retryAfter[1]) * 1000, reason: 'retry-after' };
  const reset = /x-ratelimit-reset[:\s]+(\d+)/.exec(text);
  if (reset) {
    const waitMs = Math.max(1000, Number(reset[1]) * 1000 - nowMs);
    return { limited: true, waitMs, reason: 'x-ratelimit-reset' };
  }
  const secondary = /secondary|abuse/.test(text);
  const base = secondary ? 60_000 : 5_000;
  return {
    limited: true,
    waitMs: Math.min(15 * 60_000, base * 2 ** attempt),
    reason: secondary ? 'secondary limit backoff' : 'rate-limit backoff',
  };
}

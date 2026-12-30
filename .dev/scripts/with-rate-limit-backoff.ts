import { classifyRateLimit } from './classify-rate-limit';

/** Run a gh-shaped command, backing off and retrying in place on rate limits. */
export async function withRateLimitBackoff(
  runOnce: () => Promise<{ code: number; out: string }>,
  opts: {
    maxRetries?: number;
    sleep?: (ms: number) => Promise<void>;
    log?: (msg: string) => void;
  } = {},
): Promise<{ code: number; out: string }> {
  const sleep = opts.sleep ?? ((ms: number) => Bun.sleep(ms));
  let result = await runOnce();
  for (let attempt = 0; result.code !== 0 && attempt < (opts.maxRetries ?? 4); attempt++) {
    const verdict = classifyRateLimit(result.out, attempt);
    if (!verdict.limited) break;
    opts.log?.(
      `github ${verdict.reason}: backing off ${Math.round(verdict.waitMs / 1000)}s (retry ${attempt + 1}, same request)`,
    );
    await sleep(verdict.waitMs);
    result = await runOnce();
  }
  return result;
}

import { evaluateLoad } from './evaluate-load';
import type { WaitForLoadOptions, WaitForLoadResult } from './load-aware';
import { parseLoadThresholds } from './parse-load-thresholds';
import { readLoadSample } from './read-load-sample';

/** Poll until the load check passes or the timeout elapses. */
export async function waitForLoad(options: WaitForLoadOptions): Promise<WaitForLoadResult> {
  const thresholds = options.thresholds ?? parseLoadThresholds();
  const sampleFn = options.sample ?? readLoadSample;
  const sleep = options.sleep ?? ((ms: number) => Bun.sleep(ms));
  const now = options.now ?? Date.now;
  const started = now();
  let announced = false;
  for (;;) {
    const sample = sampleFn();
    const evaluation = evaluateLoad(sample, thresholds);
    const waitedMs = now() - started;
    if (evaluation.ok || waitedMs >= options.timeoutMs)
      return { ok: evaluation.ok, waitedMs, sample, evaluation };
    if (!announced) {
      options.onWait?.(evaluation, sample);
      announced = true;
    }
    await sleep(Math.min(Math.max(1, thresholds.pollMs), options.timeoutMs - waitedMs));
  }
}

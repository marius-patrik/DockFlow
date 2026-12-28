export interface FirstSuccessVerdict {
  met: boolean;
  budgetMs: number;
  elapsedMs: number;
  detail: string;
}

/**
 * Production-grade bar, first criterion (TODO row 35): a first-time
 * user reaches a first success within 60 seconds. The headless flow
 * measures navigation start to the first opened panel with real
 * content; this verdict is the exact pass condition it checks.
 * An unmeasured or unsuccessful run never reads as met.
 */
export function firstSuccessVerdict(input: {
  elapsedMs: number;
  succeeded: boolean;
}): FirstSuccessVerdict {
  const budgetMs = 60_000;
  const elapsedMs = Math.round(input.elapsedMs);
  const met = input.succeeded && elapsedMs > 0 && elapsedMs <= budgetMs;
  const detail = !input.succeeded
    ? `no first success reached (${elapsedMs}ms elapsed)`
    : met
      ? `first success in ${elapsedMs}ms of ${budgetMs}ms budget`
      : `first success took ${elapsedMs}ms, over ${budgetMs}ms budget`;
  return { met, budgetMs, elapsedMs, detail };
}

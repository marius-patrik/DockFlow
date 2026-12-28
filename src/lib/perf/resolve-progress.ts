/**
 * Progress honesty (UX checklist §10, TODO row 45): a percentage is
 * shown only when the total is actually measured. An unknown total
 * (still counting, server has not reported) is indeterminate with a
 * stage label — never a fabricated 0% or 100% — and a time-remaining
 * estimate appears only once real throughput has been observed.
 */
export interface ResolvedProgress {
  kind: 'indeterminate' | 'determinate' | 'complete';
  /** 0–100, present exactly when the total is measured. */
  percent: number | null;
  /** Present only with observed throughput and work remaining. */
  etaMs: number | null;
  done: number;
  total: number | null;
}

export function resolveProgress(input: {
  done: number;
  /** Measured total, or null while it is still being counted. */
  total: number | null;
  startedAtMs?: number;
  nowMs?: number;
  /** Caller knows the work finished (e.g. measured empty total). */
  complete?: boolean;
}): ResolvedProgress {
  const done = Math.max(0, Math.floor(input.done) || 0);
  const total =
    input.total !== null && Number.isFinite(input.total) && input.total > 0
      ? Math.floor(input.total)
      : null;
  if (input.complete) {
    return { kind: 'complete', percent: 100, etaMs: null, done, total };
  }
  if (total === null) {
    return { kind: 'indeterminate', percent: null, etaMs: null, done, total: null };
  }
  const clampedDone = Math.min(done, total);
  const percent = Math.round((clampedDone / total) * 1000) / 10;
  if (clampedDone >= total) {
    return { kind: 'complete', percent: 100, etaMs: null, done: clampedDone, total };
  }
  const elapsed =
    input.startedAtMs !== undefined && input.nowMs !== undefined
      ? Math.max(0, input.nowMs - input.startedAtMs)
      : 0;
  const etaMs =
    clampedDone > 0 && elapsed > 0
      ? Math.round((elapsed / clampedDone) * (total - clampedDone))
      : null;
  return { kind: 'determinate', percent, etaMs, done: clampedDone, total };
}

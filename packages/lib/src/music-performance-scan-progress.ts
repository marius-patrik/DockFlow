export function scanProgress(
  done: number,
  total: number,
  startedAtMs: number,
  nowMs: number,
): { percent: number; etaMs: number | null; done: boolean } {
  const safeTotal = Math.max(0, Math.floor(total) || 0);
  const safeDone = Math.max(0, Math.min(safeTotal, Math.floor(done) || 0));
  const percent = safeTotal === 0 ? 100 : Math.round((safeDone / safeTotal) * 1000) / 10;
  const elapsed = Math.max(0, nowMs - startedAtMs);
  const etaMs =
    safeDone > 0 && safeDone < safeTotal
      ? Math.round((elapsed / safeDone) * (safeTotal - safeDone))
      : null;
  return { percent, etaMs, done: safeDone >= safeTotal };
}

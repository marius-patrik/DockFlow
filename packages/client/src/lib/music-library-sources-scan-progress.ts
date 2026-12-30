// --- Scan progress -----------------------------------------------------------

export function scanProgress(input: {
  done: number;
  total: number;
  startedAtMs: number;
  nowMs?: number | undefined;
  errors?: number | undefined;
}): {
  percent: number;
  ratePerSec: number | null;
  etaSec: number | null;
  remaining: number;
  errors: number;
  complete: boolean;
} {
  const total = Math.max(0, Math.floor(input.total) || 0);
  const done = Math.max(0, Math.min(total || Number.MAX_SAFE_INTEGER, Math.floor(input.done) || 0));
  const nowMs = input.nowMs ?? Date.now();
  const elapsedSec = Math.max(0, (nowMs - input.startedAtMs) / 1000);
  const ratePerSec = done > 0 && elapsedSec > 0 ? done / elapsedSec : null;
  const remaining = Math.max(0, total - done);
  return {
    percent: total > 0 ? Math.round((done / total) * 1000) / 10 : 100,
    ratePerSec: ratePerSec == null ? null : Math.round(ratePerSec * 100) / 100,
    etaSec:
      ratePerSec && remaining > 0 ? Math.ceil(remaining / ratePerSec) : remaining === 0 ? 0 : null,
    remaining,
    errors: Math.max(0, Math.floor(input.errors ?? 0) || 0),
    complete: total === 0 || done >= total,
  };
}

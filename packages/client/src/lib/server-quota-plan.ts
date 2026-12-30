import type { QuotaState, ServerQuotaPlan } from './music-residency-depth';
import { warningThreshold } from './music-residency-depth-warning-threshold';

const byteCount = (name: string, value: number): number => {
  if (!Number.isFinite(value) || value < 0) throw new RangeError(`${name} must be >= 0`);
  return value;
};

/** Quota check before a copy/upload lands; over-quota refuses by name. */
export function serverQuotaPlan(input: {
  usedBytes: number;
  incomingBytes?: number | undefined;
  quotaBytes: number | null;
  warningPercent?: number | undefined;
}): ServerQuotaPlan {
  const usedBytes = byteCount('usedBytes', input.usedBytes);
  const incomingBytes = byteCount('incomingBytes', input.incomingBytes ?? 0);
  const projectedBytes = usedBytes + incomingBytes;
  if (input.quotaBytes === null)
    return {
      quotaBytes: null,
      usedBytes,
      incomingBytes,
      projectedBytes,
      headroomBytes: null,
      percentUsed: null,
      state: 'unlimited',
      fits: true,
      reasons: [],
    };
  const quotaBytes = input.quotaBytes;
  if (!Number.isFinite(quotaBytes) || quotaBytes <= 0)
    throw new RangeError('quotaBytes must be > 0, or null for unlimited');
  const percentUsed = Math.round((projectedBytes / quotaBytes) * 1000) / 10;
  const state: QuotaState =
    projectedBytes > quotaBytes
      ? 'over'
      : percentUsed >= warningThreshold(input.warningPercent)
        ? 'warning'
        : 'ok';
  return {
    quotaBytes,
    usedBytes,
    incomingBytes,
    projectedBytes,
    headroomBytes: quotaBytes - projectedBytes,
    percentUsed,
    state,
    fits: state !== 'over',
    reasons:
      state === 'over'
        ? [`Server quota exceeded by ${projectedBytes - quotaBytes} bytes`]
        : state === 'warning'
          ? [`Server quota ${percentUsed}% used after this copy`]
          : [],
  };
}

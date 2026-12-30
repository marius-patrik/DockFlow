import type { ClientStorageEstimate } from './music-residency-depth';
import { warningThreshold } from './music-residency-depth-warning-threshold';

/**
 * Normalise a `navigator.storage.estimate()` result for display. Missing or
 * unusable figures read as `unknown`, never as zero/free space.
 */
export function clientStorageEstimate(
  input:
    | {
        usage?: number | null | undefined;
        quota?: number | null | undefined;
        persisted?: boolean | null | undefined;
      }
    | null
    | undefined,
  warningPercent?: number | undefined,
): ClientStorageEstimate {
  const persistent = input?.persisted ?? null;
  const usage = input?.usage;
  const quota = input?.quota;
  if (
    usage === null ||
    usage === undefined ||
    quota === null ||
    quota === undefined ||
    !Number.isFinite(usage) ||
    !Number.isFinite(quota) ||
    usage < 0 ||
    quota <= 0
  )
    return {
      usageBytes: null,
      quotaBytes: null,
      freeBytes: null,
      percentUsed: null,
      state: 'unknown',
      persistent,
    };
  const percentUsed = Math.round((usage / quota) * 1000) / 10;
  return {
    usageBytes: usage,
    quotaBytes: quota,
    freeBytes: Math.max(0, quota - usage),
    percentUsed,
    state:
      usage >= quota ? 'full' : percentUsed >= warningThreshold(warningPercent) ? 'warning' : 'ok',
    persistent,
  };
}

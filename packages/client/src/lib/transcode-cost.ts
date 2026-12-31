import type { TranscodeCost } from './video-performance';

/**
 * Battery/thermal honesty: estimated CPU-seconds and watt-hours for a
 * transcode, assumptions stated in the label (cores busy, watts per
 * core) so the number is never presented as metered truth.
 */
export function transcodeCost(input: {
  durationSec: number;
  height: number;
  realtimeFactor: number;
  cores?: number | undefined;
  wattsPerCore?: number | undefined;
}): TranscodeCost {
  const cores = Math.max(1, input.cores ?? 2);
  const wattsPerCore = input.wattsPerCore ?? 12;
  const factor = input.realtimeFactor > 0 ? input.realtimeFactor : 1;
  const wallSeconds = Math.max(0, input.durationSec) / factor;
  const cpuSeconds = wallSeconds * cores;
  const wattHours = (cpuSeconds * wattsPerCore) / 3600;
  return {
    cpuSeconds,
    wattHours,
    label: `≈${cpuSeconds.toFixed(0)} CPU-seconds, ≈${wattHours.toFixed(2)} Wh (${input.height}p at ${factor.toFixed(2)}× realtime, ${cores} cores × ${wattsPerCore} W assumed, not metered).`,
  };
}

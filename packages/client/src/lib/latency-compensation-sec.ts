import type { MusicDeviceState } from '@dockflow/plugin-music/functions/music-devices';

/**
 * Bluetooth / wireless outputs add audible delay; when the platform
 * reports output latency (or the label looks wireless) a transfer
 * seeks slightly ahead so the receiving device lands on the beat the
 * sender was hearing.
 */
export function latencyCompensationSec(state: MusicDeviceState): number {
  if (state.outputLatencyMs > 0) return Math.min(0.5, state.outputLatencyMs / 1000);
  if (/bluetooth|airpods|buds|wireless|bt\b/i.test(state.outputLabel)) return 0.2;
  return 0;
}

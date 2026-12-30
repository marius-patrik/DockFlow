import type { MusicDeviceRecord } from '@dockflow/plugin-music/functions/music-devices';

/**
 * Position a device should be at now, extrapolated from its last
 * heartbeat so remote views tick smoothly between heartbeats.
 */
export function extrapolatedPositionSec(record: MusicDeviceRecord, nowMs: number): number {
  const { state } = record;
  if (!state.playing) return state.positionSec;
  const elapsed = Math.max(0, (nowMs - record.lastSeenMs) / 1000);
  const position = state.positionSec + elapsed;
  return state.durationSec > 0 ? Math.min(position, state.durationSec) : position;
}

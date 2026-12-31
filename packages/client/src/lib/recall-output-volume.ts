import type { OutputVolume, OutputVolumes } from './music-playback-engine';
import { clamp } from './music-playback-engine-clamp';

export function recallOutputVolume(
  map: OutputVolumes,
  deviceId: string,
  fallback: OutputVolume,
): OutputVolume {
  const stored = deviceId ? map[deviceId] : undefined;
  return stored
    ? { volume: clamp(stored.volume, 0, 1, fallback.volume), muted: stored.muted === true }
    : fallback;
}

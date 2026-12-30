import type { OutputVolume, OutputVolumes } from './music-playback-engine';
import { clamp } from './music-playback-engine-clamp';

/** Per-output memory: remember under the device id, recall on switch. */
export function rememberOutputVolume(
  map: OutputVolumes,
  deviceId: string,
  value: OutputVolume,
): OutputVolumes {
  if (!deviceId) return map;
  return {
    ...map,
    [deviceId]: { volume: clamp(value.volume, 0, 1, 1), muted: value.muted === true },
  };
}

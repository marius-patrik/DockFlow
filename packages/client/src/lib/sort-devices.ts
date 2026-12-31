import type { MusicDeviceRecord } from '@dockflow/plugin-music/functions/music-devices';
import { deviceOnline } from './device-online';

/** Sort for display: online first, playing first, then most recent. */
export function sortDevices(records: MusicDeviceRecord[], nowMs: number): MusicDeviceRecord[] {
  return [...records].sort((a, b) => {
    const onlineA = deviceOnline(a, nowMs) ? 0 : 1;
    const onlineB = deviceOnline(b, nowMs) ? 0 : 1;
    if (onlineA !== onlineB) return onlineA - onlineB;
    const playingA = a.state.playing ? 0 : 1;
    const playingB = b.state.playing ? 0 : 1;
    if (playingA !== playingB) return playingA - playingB;
    return b.lastSeenMs - a.lastSeenMs;
  });
}

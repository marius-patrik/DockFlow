import {
  DEVICE_ONLINE_MS,
  type MusicDeviceRecord,
} from '@dockflow/plugin-music/functions/music-devices';

export function deviceOnline(
  record: Pick<MusicDeviceRecord, 'lastSeenMs'>,
  nowMs: number,
): boolean {
  return nowMs - record.lastSeenMs <= DEVICE_ONLINE_MS;
}

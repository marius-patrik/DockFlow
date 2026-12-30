import { DEVICE_ONLINE_MS, type MusicDeviceRecord } from './music-devices';

export function deviceOnline(
  record: Pick<MusicDeviceRecord, 'lastSeenMs'>,
  nowMs: number,
): boolean {
  return nowMs - record.lastSeenMs <= DEVICE_ONLINE_MS;
}

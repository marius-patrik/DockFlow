import { DEVICE_ID_RE } from '@dockflow/lib/music/music-devices';

export function isMusicDeviceId(value: unknown): value is string {
  return typeof value === 'string' && DEVICE_ID_RE.test(value);
}

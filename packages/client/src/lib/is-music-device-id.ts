import { DEVICE_ID_RE } from './music-devices';

export function isMusicDeviceId(value: unknown): value is string {
  return typeof value === 'string' && DEVICE_ID_RE.test(value);
}

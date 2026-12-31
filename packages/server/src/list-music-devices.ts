import { sortDevices } from '@dockflow/client/lib/sort-devices';
import type { DeviceEntry } from './music-devices';
import { accountDevices } from './music-devices-account-devices';
import { publicDevice } from './music-devices-public-device';

/** Public device list for other music procedures (slice 23 automation). */
export function listMusicDevices(userId: string) {
  const now = Date.now();
  const devices = accountDevices(userId);
  return sortDevices(
    [...devices.values()].map((entry) => entry.record),
    now,
  ).map((record) => publicDevice(devices.get(record.deviceId) as DeviceEntry, now));
}

import { DEVICE_FORGET_MS } from '@dockflow/plugin-music/functions/music-devices';
import { type DeviceEntry, registry } from './music-devices';

export function accountDevices(userId: string): Map<string, DeviceEntry> {
  let devices = registry.get(userId);
  if (!devices) {
    devices = new Map();
    registry.set(userId, devices);
  }
  const cutoff = Date.now() - DEVICE_FORGET_MS;
  for (const [id, entry] of devices) {
    if (entry.record.lastSeenMs < cutoff) devices.delete(id);
  }
  return devices;
}

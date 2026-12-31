import { deviceOnline } from '@dockflow/client/lib/device-online';
import { extrapolatedPositionSec } from '@dockflow/client/lib/extrapolated-position-sec';
import type { DeviceEntry } from './music-devices';

export function publicDevice(entry: DeviceEntry, nowMs: number) {
  const { record } = entry;
  return {
    deviceId: record.deviceId,
    name: record.name,
    kind: record.kind,
    online: deviceOnline(record, nowMs),
    lastSeenMs: record.lastSeenMs,
    state: {
      ...record.state,
      positionSec: extrapolatedPositionSec(record, nowMs),
    },
  };
}

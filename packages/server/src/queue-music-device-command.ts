import { randomUUID } from 'node:crypto';
import { deviceOnline } from '@dockflow/client/lib/device-online';
import { normalizeDeviceCommand } from '@dockflow/client/lib/normalize-device-command';
import { MAX_QUEUED_COMMANDS } from '@dockflow/plugin-music/functions/music-devices';
import { accountDevices } from './music-devices-account-devices';

/**
 * Queue a command for a device from another music procedure.
 * Returns the target summary, or null when the device is unknown.
 */
export function queueMusicDeviceCommand(
  userId: string,
  targetDeviceId: string,
  rawCommand: Record<string, unknown>,
  fromDeviceId = 'automation',
) {
  const devices = accountDevices(userId);
  const target = devices.get(targetDeviceId);
  if (!target) return null;
  const command = normalizeDeviceCommand(rawCommand, {
    id: randomUUID(),
    fromDeviceId,
    createdAtMs: Date.now(),
  });
  if (!command) return null;
  target.commands = [...target.commands.slice(-(MAX_QUEUED_COMMANDS - 1)), command];
  return {
    deviceId: target.record.deviceId,
    name: target.record.name,
    online: deviceOnline(target.record, Date.now()),
  };
}

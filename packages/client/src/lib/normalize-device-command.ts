import {
  COMMAND_TYPES,
  type MusicDeviceCommand,
  type MusicDeviceCommandType,
} from '@dockflow/plugin-music/functions/music-devices';
import { clamp } from './music-devices-clamp';
import { normalizeTransferPayload } from './normalize-transfer-payload';

/** Validate a remote command; returns null for anything malformed. */
export function normalizeDeviceCommand(
  input: unknown,
  meta: { id: string; fromDeviceId: string; createdAtMs: number },
): MusicDeviceCommand | null {
  const raw = (input ?? {}) as Record<string, unknown>;
  const type = raw.type as MusicDeviceCommandType;
  if (!COMMAND_TYPES.includes(type)) return null;
  const command: MusicDeviceCommand = { ...meta, type };
  if (type === 'seek') {
    if (typeof raw.seekSec !== 'number' || !Number.isFinite(raw.seekSec)) return null;
    command.seekSec = clamp(raw.seekSec, 0, 24 * 3600, 0);
  }
  if (type === 'volume') {
    if (typeof raw.volume !== 'number' || !Number.isFinite(raw.volume)) return null;
    command.volume = clamp(raw.volume, 0, 1, 1);
  }
  if (type === 'transfer') {
    const transfer = normalizeTransferPayload(raw.transfer);
    if (!transfer) return null;
    command.transfer = transfer;
  }
  return command;
}

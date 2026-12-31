import type {
  MusicDeviceRecord,
  MusicTransferPayload,
} from '@dockflow/plugin-music/functions/music-devices';
import { extrapolatedPositionSec } from './extrapolated-position-sec';
import { latencyCompensationSec } from './latency-compensation-sec';
import { normalizeTransferPayload } from './normalize-transfer-payload';

/**
 * Build the transfer payload that hands this device's queue to
 * another device at the extrapolated position (plus latency
 * compensation), so playback continues where it left off.
 */
export function buildTransferPayload(args: {
  queue: {
    items: MusicTransferPayload['items'];
    currentIndex: number;
    contextLabel: string;
    shuffle: boolean;
    repeat: 'off' | 'all' | 'one';
  };
  record: MusicDeviceRecord;
  nowMs: number;
}): MusicTransferPayload | null {
  if (args.queue.items.length === 0) return null;
  const position =
    extrapolatedPositionSec(args.record, args.nowMs) +
    (args.record.state.playing ? latencyCompensationSec(args.record.state) : 0);
  return normalizeTransferPayload({
    ...args.queue,
    positionSec: position,
    playing: args.record.state.playing,
    volume: args.record.state.volume,
  });
}

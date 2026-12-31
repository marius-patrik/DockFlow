import type { MusicQueueTiming } from '@dockflow/plugin-music/functions/music-queue-depth';
import type { MusicQueueState } from './music-queue';
import { queueDurationMs } from './queue-duration-ms';

/** Queue total duration and end time. `positionMs` is the playhead inside
 * the current item; `rate` is playback speed (1 = normal). Repeat-all /
 * repeat-one never ends, so endsAtMs is null there. */
export function queueTiming(
  state: MusicQueueState,
  options: { nowMs: number; positionMs?: number; rate?: number },
): MusicQueueTiming {
  const totalMs = queueDurationMs(state.items);
  const unknownDurationCount = state.items.filter((item) => item.durationMs == null).length;
  const current = state.currentIndex >= 0 ? state.items[state.currentIndex] : undefined;
  const rate = options.rate && options.rate > 0 ? options.rate : 1;
  const currentRemaining = current
    ? Math.max((current.durationMs ?? 0) - Math.max(options.positionMs ?? 0, 0), 0)
    : 0;
  const afterMs = queueDurationMs(state.items.slice(state.currentIndex + 1));
  const remainingMs = Math.round((currentRemaining + afterMs) / rate);
  const endsAtMs =
    state.items.length && state.repeat === 'off' ? options.nowMs + remainingMs : null;
  return { totalMs, remainingMs, endsAtMs, unknownDurationCount };
}

import type { MusicQueueState } from './music-queue';
import { queueItemOrigin } from './queue-item-origin';

/** End of the contiguous manual-queue block after the current item. */
export function queuedBlockEnd(state: MusicQueueState): number {
  let end = state.currentIndex + 1;
  while (end < state.items.length) {
    const item = state.items[end];
    if (!item || queueItemOrigin(item) !== 'queued') break;
    end += 1;
  }
  return end;
}

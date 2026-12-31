import type { MusicQueueState } from '@dockflow/lib/music-queue';

/** Index playback returns to when skipping the remaining queued items:
 * the first context item after current, or -1 when the context is done. */
export function returnToContextIndex(state: MusicQueueState): number {
  for (let index = state.currentIndex + 1; index < state.items.length; index += 1) {
    if (state.items[index]?.origin !== 'queued') return index;
  }
  return -1;
}

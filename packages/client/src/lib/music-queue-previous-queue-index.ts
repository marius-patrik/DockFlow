import type { MusicQueueState } from './music-queue';

export function previousQueueIndex(state: MusicQueueState): number {
  if (!state.items.length) return -1;
  if (state.currentIndex > 0) return state.currentIndex - 1;
  return state.repeat === 'all' ? state.items.length - 1 : state.currentIndex;
}

import type { MusicQueueState } from '@dockflow/lib/music-queue';

export function removeQueueItem(state: MusicQueueState, index: number): MusicQueueState {
  if (index < 0 || index >= state.items.length) return state;
  const items = state.items.filter((_, i) => i !== index);
  let currentIndex = state.currentIndex;
  if (index < currentIndex) currentIndex -= 1;
  else if (index === currentIndex) currentIndex = Math.min(currentIndex, items.length - 1);
  return { ...state, items, currentIndex };
}

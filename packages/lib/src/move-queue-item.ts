import type { MusicQueueState } from '@dockflow/lib/music-queue';

/** Move item, keeping currentIndex pointing at the same item. */
export function moveQueueItem(state: MusicQueueState, from: number, to: number): MusicQueueState {
  if (from === to || from < 0 || to < 0 || from >= state.items.length || to >= state.items.length)
    return state;
  const items = [...state.items];
  const [item] = items.splice(from, 1);
  if (!item) return state;
  items.splice(to, 0, item);
  let currentIndex = state.currentIndex;
  if (currentIndex === from) currentIndex = to;
  else if (from < currentIndex && to >= currentIndex) currentIndex -= 1;
  else if (from > currentIndex && to <= currentIndex) currentIndex += 1;
  return { ...state, items, currentIndex };
}

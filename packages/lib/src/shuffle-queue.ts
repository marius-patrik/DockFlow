import type { MusicQueueState } from '@dockflow/lib/music-queue';

/** Fisher–Yates in place on a copy; current item stays current. */
export function shuffleQueue(
  state: MusicQueueState,
  random: () => number = Math.random,
): MusicQueueState {
  const items = [...state.items];
  const current = state.currentIndex >= 0 ? items[state.currentIndex] : undefined;
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = items[i];
    const b = items[j];
    if (a && b) {
      items[i] = b;
      items[j] = a;
    }
  }
  return {
    ...state,
    items,
    currentIndex: current ? items.indexOf(current) : state.currentIndex,
  };
}

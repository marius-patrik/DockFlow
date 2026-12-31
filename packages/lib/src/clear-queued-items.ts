import type { MusicQueueState } from '@dockflow/lib/music-queue';

/** Drop every explicitly queued item that has not played yet, keeping the
 * current item and the context intact. */
export function clearQueuedItems(state: MusicQueueState): MusicQueueState {
  let removedBeforeCurrent = 0;
  const items = state.items.filter((item, index) => {
    const drop = item.origin === 'queued' && index !== state.currentIndex;
    if (drop && index < state.currentIndex) removedBeforeCurrent += 1;
    return !drop;
  });
  return { ...state, items, currentIndex: state.currentIndex - removedBeforeCurrent };
}

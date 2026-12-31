import type { MusicQueueItem, MusicQueueState } from '@dockflow/lib/music-queue';

/** Drop later duplicates (same trackId, or same title+artist snapshot). */
export function dedupeQueue(state: MusicQueueState): MusicQueueState {
  const seen = new Set<string>();
  const items: MusicQueueItem[] = [];
  let currentIndex = -1;
  state.items.forEach((item, index) => {
    const key = item.trackId != null ? `id:${item.trackId}` : `snap:${item.title} ${item.artist}`;
    if (seen.has(key)) return;
    seen.add(key);
    if (index === state.currentIndex) currentIndex = items.length;
    items.push(item);
  });
  if (currentIndex < 0 && items.length)
    currentIndex = Math.min(state.currentIndex, items.length - 1);
  return { ...state, items, currentIndex };
}

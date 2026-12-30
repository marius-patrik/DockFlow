import type { MusicQueueItem, MusicQueueState } from './music-queue';
import { type MusicQueueDepthPrefs } from '@dockflow/plugin-music/functions/music-queue-depth';

/** Insert explicitly queued items. `next` inserts after the current item
 * (fifo: after the already-queued run, so earlier play-next items keep
 * priority; lifo: immediately after current). `append` adds at the end.
 * Either way the context items after the insertion point stay in order,
 * so playback resumes the context once queued items are done. */
export function insertQueuedItems(
  state: MusicQueueState,
  items: MusicQueueItem[],
  mode: 'next' | 'append',
  order: MusicQueueDepthPrefs['playNextOrder'] = 'fifo',
): MusicQueueState {
  if (!items.length) return state;
  const tagged = items.map((item) => ({ ...item, origin: 'queued' as const }));
  const next = [...state.items];
  if (mode === 'append' || state.currentIndex < 0) {
    next.push(...tagged);
    return { ...state, items: next };
  }
  let at = state.currentIndex + 1;
  if (order === 'fifo') {
    while (at < next.length && next[at]?.origin === 'queued') at += 1;
  }
  next.splice(at, 0, ...tagged);
  return { ...state, items: next };
}

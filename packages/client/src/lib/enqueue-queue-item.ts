import type { MusicQueueItem, MusicQueueState } from './music-queue';
import { queuedBlockEnd } from './queued-block-end';

/** Play-next / add-to-queue (slice 31): both append FIFO to the manual
 * block after current, so queued items play before the context resumes
 * and no context item is skipped. With nothing playing, appends. */
export function enqueueQueueItem(state: MusicQueueState, item: MusicQueueItem): MusicQueueState {
  const queued = { ...item, origin: 'queued' as const };
  if (state.currentIndex < 0 || state.items.length === 0)
    return { ...state, items: [...state.items, queued] };
  const items = [...state.items];
  items.splice(queuedBlockEnd(state), 0, queued);
  return { ...state, items };
}

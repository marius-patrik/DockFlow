/** Music queue model (docs/plans/music-app.md §2/§5): queue items are
 * snapshots referencing a logical library track when one exists, so
 * catalogue previews can queue before import. Pure ops, shared by the
 * panel and the smoke script; persistence is server-side music_queue. */

/** Where a queue item came from: the playing context (album/playlist/
 * artist/radio/…) or an explicit play-next / add-to-queue insertion.
 * Context-aware next plays queued items first, then resumes the context. */
export type MusicQueueItemOrigin = 'context' | 'queued';

/** Kind of context a queue was built from (slice 43). */
export type MusicQueueContextKind =
  'album' | 'playlist' | 'artist' | 'radio' | 'library' | 'search' | 'mix' | 'podcast' | 'other';

export interface MusicQueueItem {
  trackId: number | null;
  title: string;
  artist: string;
  artworkUrl: string | null;
  /** Playable URL snapshot (preview/remote); server tracks resolve by id. */
  url: string | null;
  durationMs: number | null;
  /** How the item entered the queue (slice 31); absent = context for
   * queues persisted before origins existed. */
  origin?: MusicQueueOrigin | undefined;
}

export type MusicQueueOrigin = 'context' | 'queued' | 'autoplay';

export function queueItemOrigin(item: MusicQueueItem): MusicQueueOrigin {
  return item.origin ?? 'context';
}

export type MusicRepeat = 'off' | 'all' | 'one';

export interface MusicQueueState {
  items: MusicQueueItem[];
  currentIndex: number;
  contextLabel: string;
  /** Slice 43: kind behind contextLabel; session-level (label persists). */
  contextKind?: MusicQueueContextKind;
  shuffle: boolean;
  repeat: MusicRepeat;
}

export const emptyQueue: MusicQueueState = {
  items: [],
  currentIndex: -1,
  contextLabel: '',
  shuffle: false,
  repeat: 'off',
};

/** Index after `current` for next/ended, or -1 to stop. Shuffle picks a
 * different index when possible; repeat-one only applies to auto-advance. */
export function nextQueueIndex(
  state: MusicQueueState,
  options: { auto?: boolean; random?: () => number } = {},
): number {
  const { items, currentIndex, repeat, shuffle } = state;
  if (!items.length) return -1;
  if (options.auto && repeat === 'one' && currentIndex >= 0) return currentIndex;
  if (shuffle && items.length > 1) {
    const random = options.random ?? Math.random;
    let next = Math.floor(random() * items.length);
    if (next === currentIndex) next = (next + 1) % items.length;
    return next;
  }
  const next = currentIndex + 1;
  if (next < items.length) return next;
  return repeat === 'all' ? 0 : -1;
}

export function previousQueueIndex(state: MusicQueueState): number {
  if (!state.items.length) return -1;
  if (state.currentIndex > 0) return state.currentIndex - 1;
  return state.repeat === 'all' ? state.items.length - 1 : state.currentIndex;
}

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

export function removeQueueItem(state: MusicQueueState, index: number): MusicQueueState {
  if (index < 0 || index >= state.items.length) return state;
  const items = state.items.filter((_, i) => i !== index);
  let currentIndex = state.currentIndex;
  if (index < currentIndex) currentIndex -= 1;
  else if (index === currentIndex) currentIndex = Math.min(currentIndex, items.length - 1);
  return { ...state, items, currentIndex };
}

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

export function queueDurationMs(items: MusicQueueItem[]): number {
  return items.reduce((sum, item) => sum + (item.durationMs ?? 0), 0);
}

/** Mark a fresh context (album/playlist/artist/radio/library set). */
export function contextQueueItems(items: MusicQueueItem[]): MusicQueueItem[] {
  return items.map((item) => ({ ...item, origin: 'context' as const }));
}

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

export interface QueueTiming {
  totalMs: number;
  /** Current remainder + everything upcoming (known durations only). */
  remainingMs: number;
  remainingCount: number;
  queuedAhead: number;
  contextAhead: number;
  unknownDurationCount: number;
  /** Projected end epoch ms; null when repeat keeps it going or empty. */
  endsAtMs: number | null;
  /** Context label playback resumes after the manual block, if any. */
  resumesContextLabel: string;
}

export function queueTiming(
  state: MusicQueueState,
  positionMs = 0,
  nowMs = Date.now(),
): QueueTiming {
  const totalMs = queueDurationMs(state.items);
  const upcoming = state.items.slice(state.currentIndex + 1);
  const current = state.currentIndex >= 0 ? state.items[state.currentIndex] : undefined;
  const currentRemaining =
    current?.durationMs != null ? Math.max(0, current.durationMs - Math.max(0, positionMs)) : 0;
  const remainingMs = currentRemaining + queueDurationMs(upcoming);
  const queuedAhead = upcoming.filter((i) => queueItemOrigin(i) === 'queued').length;
  const contextAhead = upcoming.filter((i) => queueItemOrigin(i) === 'context').length;
  const unknownDurationCount = [current, ...upcoming].filter(
    (i) => i != null && i.durationMs == null,
  ).length;
  const endsAtMs =
    state.repeat === 'off' && (current != null || upcoming.length > 0) ? nowMs + remainingMs : null;
  return {
    totalMs,
    remainingMs,
    remainingCount: upcoming.length,
    queuedAhead,
    contextAhead,
    unknownDurationCount,
    endsAtMs,
    resumesContextLabel: queuedAhead > 0 && contextAhead > 0 ? state.contextLabel : '',
  };
}
  /** Slice 43: kind behind contextLabel; absent = other (legacy). */
  contextKind?: MusicQueueContextKind | undefined;

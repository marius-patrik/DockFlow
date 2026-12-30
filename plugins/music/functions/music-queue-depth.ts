/** Music slice 43: queue depth — context queues with kind + label,
 * context-aware next (queued items play first, then the album/playlist/
 * artist/radio context resumes where it left off), and queue timing
 * (total duration, remaining, end time). Pure engine shared by the panel,
 * the tRPC procedures (auto-MCP) and tests. */
import {
  type MusicQueueContextKind,
  type MusicQueueItem,
  type MusicQueueState,
  nextQueueIndex,
  queueDurationMs,
} from './music-queue';

export const QUEUE_CONTEXT_KINDS: MusicQueueContextKind[] = [
  'album',
  'playlist',
  'artist',
  'radio',
  'library',
  'search',
  'mix',
  'podcast',
  'other',
];

/** Adjustable queue-depth display/behaviour prefs (panel-persisted). */
export interface MusicQueueDepthPrefs {
  /** Show the projected end time in the queue header. */
  showEndTime: boolean;
  /** Badge explicitly queued items vs context items. */
  showOriginBadges: boolean;
  /** Play-next insertion order: fifo queues behind earlier play-next
   * items (Spotify-style); lifo puts the newest right after current. */
  playNextOrder: 'fifo' | 'lifo';
}

export const defaultQueueDepthPrefs: MusicQueueDepthPrefs = {
  showEndTime: true,
  showOriginBadges: true,
  playNextOrder: 'fifo',
};

export function parseQueueDepthPrefs(raw: string | null): MusicQueueDepthPrefs {
  if (!raw) return defaultQueueDepthPrefs;
  try {
    const parsed = JSON.parse(raw) as Partial<MusicQueueDepthPrefs>;
    return {
      showEndTime: parsed.showEndTime !== false,
      showOriginBadges: parsed.showOriginBadges !== false,
      playNextOrder: parsed.playNextOrder === 'lifo' ? 'lifo' : 'fifo',
    };
  } catch {
    return defaultQueueDepthPrefs;
  }
}

/** Build a queue from a context (album/playlist/artist/radio/…): every
 * item is tagged origin=context and the kind + label ride along so the
 * queue view and context-aware next know what resumes. */
export function buildContextQueue(
  items: MusicQueueItem[],
  options: {
    kind: MusicQueueContextKind;
    label: string;
    startIndex?: number;
    shuffle?: boolean;
    repeat?: MusicQueueState['repeat'];
  },
): MusicQueueState {
  const tagged = items.map((item) => ({ ...item, origin: 'context' as const }));
  const start = Math.min(Math.max(options.startIndex ?? 0, 0), Math.max(tagged.length - 1, 0));
  return {
    items: tagged,
    currentIndex: tagged.length ? start : -1,
    contextLabel: options.label,
    contextKind: options.kind,
    shuffle: options.shuffle ?? false,
    repeat: options.repeat ?? 'off',
  };
}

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

/** Index playback returns to when skipping the remaining queued items:
 * the first context item after current, or -1 when the context is done. */
export function returnToContextIndex(state: MusicQueueState): number {
  for (let index = state.currentIndex + 1; index < state.items.length; index += 1) {
    if (state.items[index]?.origin !== 'queued') return index;
  }
  return -1;
}

export interface MusicQueueSummary {
  contextKind: MusicQueueContextKind;
  contextLabel: string;
  total: number;
  contextCount: number;
  queuedCount: number;
  /** Items still to play after the current one. */
  upNextCount: number;
  /** Queued items still to play before the context resumes. */
  queuedUpNextCount: number;
  /** Index the context resumes at, or -1. */
  resumesContextAt: number;
  /** What plays next and why: queued insertion, context, repeat-one, end. */
  nextSource: 'queued' | 'context' | 'repeat-one' | 'none';
  nextIndex: number;
}

export function queueSummary(state: MusicQueueState): MusicQueueSummary {
  const after = state.items.slice(state.currentIndex + 1);
  const nextIndex = nextQueueIndex(state, { auto: true });
  const nextItem = nextIndex >= 0 ? state.items[nextIndex] : undefined;
  return {
    contextKind: state.contextKind ?? 'other',
    contextLabel: state.contextLabel,
    total: state.items.length,
    contextCount: state.items.filter((item) => item.origin !== 'queued').length,
    queuedCount: state.items.filter((item) => item.origin === 'queued').length,
    upNextCount: after.length,
    queuedUpNextCount: after.filter((item) => item.origin === 'queued').length,
    resumesContextAt: returnToContextIndex(state),
    nextSource:
      nextIndex < 0
        ? 'none'
        : nextIndex === state.currentIndex && state.repeat === 'one'
          ? 'repeat-one'
          : nextItem?.origin === 'queued'
            ? 'queued'
            : 'context',
    nextIndex,
  };
}

export interface MusicQueueTiming {
  /** Sum of every item duration (unknown durations count as 0). */
  totalMs: number;
  /** Current item remainder + everything after it. */
  remainingMs: number;
  /** Projected wall-clock end (epoch ms); null under repeat or when empty. */
  endsAtMs: number | null;
  /** Items with unknown duration (end time is a lower bound). */
  unknownDurationCount: number;
}

/** Queue total duration and end time. `positionMs` is the playhead inside
 * the current item; `rate` is playback speed (1 = normal). Repeat-all /
 * repeat-one never ends, so endsAtMs is null there. */
export function queueTiming(
  state: MusicQueueState,
  options: { nowMs: number; positionMs?: number; rate?: number },
): MusicQueueTiming {
  const totalMs = queueDurationMs(state.items);
  const unknownDurationCount = state.items.filter((item) => item.durationMs == null).length;
  const current = state.currentIndex >= 0 ? state.items[state.currentIndex] : undefined;
  const rate = options.rate && options.rate > 0 ? options.rate : 1;
  const currentRemaining = current
    ? Math.max((current.durationMs ?? 0) - Math.max(options.positionMs ?? 0, 0), 0)
    : 0;
  const afterMs = queueDurationMs(state.items.slice(state.currentIndex + 1));
  const remainingMs = Math.round((currentRemaining + afterMs) / rate);
  const endsAtMs =
    state.items.length && state.repeat === 'off' ? options.nowMs + remainingMs : null;
  return { totalMs, remainingMs, endsAtMs, unknownDurationCount };
}

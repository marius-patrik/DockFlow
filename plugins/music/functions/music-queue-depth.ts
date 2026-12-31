import type { MusicQueueContextKind } from './music-queue';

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
export { buildContextQueue } from '../../../packages/client/src/lib/build-context-queue';
export { clearQueuedItems } from '../../../packages/client/src/lib/clear-queued-items';
export { insertQueuedItems } from '../../../packages/client/src/lib/insert-queued-items';
export { parseQueueDepthPrefs } from '../../../packages/client/src/lib/parse-queue-depth-prefs';
export { queueSummary } from '../../../packages/client/src/lib/queue-summary';
export { returnToContextIndex } from '../../../packages/client/src/lib/return-to-context-index';

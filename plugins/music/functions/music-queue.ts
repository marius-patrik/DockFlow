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

export type MusicRepeat = 'off' | 'all' | 'one';

export interface MusicQueueState {
  items: MusicQueueItem[];
  currentIndex: number;
  contextLabel: string;
  /** Slice 43: kind behind contextLabel; session-level (label persists);
   * absent = other (legacy). */
  contextKind?: MusicQueueContextKind | undefined;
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

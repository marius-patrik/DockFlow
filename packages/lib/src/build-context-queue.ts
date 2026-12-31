import type {
  MusicQueueContextKind,
  MusicQueueItem,
  MusicQueueState,
} from '@dockflow/lib/music-queue';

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

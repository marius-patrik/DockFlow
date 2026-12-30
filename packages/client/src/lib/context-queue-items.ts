import type { MusicQueueItem } from './music-queue';

/** Mark a fresh context (album/playlist/artist/radio/library set). */
export function contextQueueItems(items: MusicQueueItem[]): MusicQueueItem[] {
  return items.map((item) => ({ ...item, origin: 'context' as const }));
}

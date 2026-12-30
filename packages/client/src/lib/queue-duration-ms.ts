import type { MusicQueueItem } from './music-queue';

export function queueDurationMs(items: MusicQueueItem[]): number {
  return items.reduce((sum, item) => sum + (item.durationMs ?? 0), 0);
}

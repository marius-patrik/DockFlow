import type { MusicQueueItem, MusicQueueOrigin } from './music-queue';

export function queueItemOrigin(item: MusicQueueItem): MusicQueueOrigin {
  return item.origin ?? 'context';
}

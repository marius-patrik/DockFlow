import type { MusicQueueItem, MusicQueueOrigin } from '@dockflow/lib/music-queue';

export function queueItemOrigin(item: MusicQueueItem): MusicQueueOrigin {
  return item.origin ?? 'context';
}

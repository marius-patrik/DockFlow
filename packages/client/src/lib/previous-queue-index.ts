import type { QueueItem } from './video-open';

export function previousQueueIndex(queue: QueueItem[], current: number): number | null {
  if (queue.length === 0) return null;
  return current > 0 ? current - 1 : 0;
}

import type { QueueItem } from './video-open';

export function nextQueueIndex(
  queue: QueueItem[],
  current: number,
  loop: 'off' | 'one' | 'all',
): number | null {
  if (queue.length === 0) return null;
  if (loop === 'one') return current >= 0 && current < queue.length ? current : 0;
  if (current + 1 < queue.length) return current + 1;
  return loop === 'all' ? 0 : null;
}

import type { QueueItem } from './video-open';

/** Enqueue without duplicating the currently queued target order. */
export function enqueueItems(queue: QueueItem[], items: QueueItem[]): QueueItem[] {
  const seen = new Set(queue.map((item) => item.target));
  return [...queue, ...items.filter((item) => !seen.has(item.target))];
}

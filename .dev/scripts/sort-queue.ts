import type { QueueEntry } from './land-queue-state';
import { queuePriority } from './queue-priority';

export function sortQueue(entries: QueueEntry[]): QueueEntry[] {
  return [...entries].sort(
    (a, b) =>
      queuePriority(a.branch) - queuePriority(b.branch) ||
      a.enqueuedAt.localeCompare(b.enqueuedAt) ||
      a.branch.localeCompare(b.branch),
  );
}

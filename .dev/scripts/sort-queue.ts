import { effectivePriority } from './effective-priority';
import type { QueueEntry } from './land-queue-state';

export function sortQueue(entries: QueueEntry[]): QueueEntry[] {
  return [...entries].sort(
    (a, b) =>
      effectivePriority(a) - effectivePriority(b) ||
      a.enqueuedAt.localeCompare(b.enqueuedAt) ||
      a.branch.localeCompare(b.branch),
  );
}

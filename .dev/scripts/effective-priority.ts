import type { QueueEntry } from './land-queue-state';
import { queuePriority } from './queue-priority';

/** Branch-name priority, raised by an absorbed contained fix tip. */
export function effectivePriority(entry: QueueEntry): number {
  return entry.containsFix ? 0 : queuePriority(entry.branch);
}

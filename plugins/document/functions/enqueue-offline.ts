import type { EditOp, OfflineQueue } from './collaboration';

export function enqueueOffline(queue: OfflineQueue, op: EditOp): OfflineQueue {
  return { ops: [...queue.ops, op] };
}

import type { QueueState } from './land-queue-state';

export const emptyState = (): QueueState => ({ entries: [], updatedAt: new Date().toISOString() });

/** Fix-forward work lands first when dev is red or a fix is waiting. */
export function queuePriority(branch: string): number {
  return /(^|\/)(ci|fix|efficiency|land-queue)|ci-fix|fix-/.test(branch) ? 0 : 1;
}

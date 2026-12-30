import type { QueueState } from './land-queue-state';

export const emptyState = (): QueueState => ({ entries: [], updatedAt: new Date().toISOString() });

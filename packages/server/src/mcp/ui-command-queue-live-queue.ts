import { queues, TTL_MS, type UiCommand } from './ui-command-queue';

export function liveQueue(userId: string): UiCommand[] {
  const now = Date.now();
  const queue = (queues.get(userId) ?? []).filter((c) => now - c.createdAt < TTL_MS);
  queues.set(userId, queue);
  return queue;
}

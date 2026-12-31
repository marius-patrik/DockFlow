/**
 * Refill: hygiene/cron checks call this when a slot frees; refill
 * immediately up to free slots and queued tasks while load/CI have
 * headroom. Pile size never reduces refill.
 */
export function refillDecision(input: {
  freeSlots: number;
  queuedTasks: number;
  loadOk: boolean;
  ciQueued: number | null;
  ciQueueLimit: number;
}): { refill: number; reason: string } {
  if (!input.loadOk) return { refill: 0, reason: 'load headroom' };
  if (input.ciQueued !== null && input.ciQueued >= input.ciQueueLimit) {
    return { refill: 0, reason: `CI queue ${input.ciQueued} >= limit ${input.ciQueueLimit}` };
  }
  const refill = Math.max(0, Math.min(input.freeSlots, input.queuedTasks));
  return { refill, reason: refill > 0 ? 'refill now, parallel to landing' : 'no free slot/task' };
}

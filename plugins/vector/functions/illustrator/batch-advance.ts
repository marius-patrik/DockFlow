import type { BatchItem } from './web-depth';

/** Advance the batch: start next queued, or settle the running item. */
export function batchAdvance(
  items: BatchItem[],
  settle?: { ok: boolean; bytes?: number; error?: string },
): BatchItem[] {
  const runningIndex = items.findIndex((i) => i.state === 'running');
  if (runningIndex >= 0 && settle) {
    return items.map((item, index) =>
      index === runningIndex
        ? {
            ...item,
            state: settle.ok ? ('done' as const) : ('failed' as const),
            bytes: settle.bytes ?? item.bytes,
            ...(settle.error ? { error: settle.error } : {}),
          }
        : item,
    );
  }
  const nextIndex = items.findIndex((i) => i.state === 'queued');
  if (nextIndex < 0) return items;
  return items.map((item, index) =>
    index === nextIndex ? { ...item, state: 'running' as const } : item,
  );
}

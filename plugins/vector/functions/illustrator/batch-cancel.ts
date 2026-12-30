import type { BatchItem } from './web-depth';

export function batchCancel(items: BatchItem[]): BatchItem[] {
  return items.map((item) =>
    item.state === 'queued' || item.state === 'running'
      ? { ...item, state: 'cancelled' as const }
      : item,
  );
}

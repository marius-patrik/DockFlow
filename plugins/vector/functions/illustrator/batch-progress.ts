import type { BatchItem, BatchProgress } from './web-depth';

export function batchProgress(items: BatchItem[]): BatchProgress {
  const total = items.length;
  const done = items.filter((i) => i.state === 'done' || i.state === 'failed').length;
  const bytesTotal = items.reduce((sum, i) => sum + i.bytes, 0);
  const bytesDone = items.filter((i) => i.state === 'done').reduce((sum, i) => sum + i.bytes, 0);
  return {
    items,
    done,
    total,
    percent: total === 0 ? 100 : Math.round((done / total) * 100),
    bytesDone,
    bytesTotal,
    finished: items.every((i) => i.state !== 'queued' && i.state !== 'running'),
    cancelled: items.some((i) => i.state === 'cancelled'),
  };
}

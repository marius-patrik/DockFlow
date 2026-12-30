import type { BatchItem } from './web-depth';

export function batchPlan(filenames: { filename: string; bytes?: number }[]): BatchItem[] {
  return filenames.map((f) => ({ filename: f.filename, bytes: f.bytes ?? 0, state: 'queued' }));
}

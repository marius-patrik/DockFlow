import type { BatchExportProgress } from './colour-table-types';

export function createBatchProgress(total: number): BatchExportProgress {
  return {
    phase: total > 0 ? 'queued' : 'done',
    total,
    completed: 0,
    currentFile: null,
    files: [],
    totalBytes: 0,
    percent: total > 0 ? 0 : 100,
    error: null,
  };
}

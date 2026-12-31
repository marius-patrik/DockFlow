import type { BatchExportProgress } from './colour-table-types';

/** Pure progress reducer shared by the server job + panel readout. */
export function advanceBatchProgress(
  state: BatchExportProgress,
  event:
    | { type: 'start-file'; filename: string }
    | { type: 'finish-file'; filename: string; bytes: number }
    | { type: 'archiving' }
    | { type: 'done' }
    | { type: 'failed'; error: string }
    | { type: 'cancelled' },
): BatchExportProgress {
  if (state.phase === 'done' || state.phase === 'failed' || state.phase === 'cancelled') {
    return state;
  }
  switch (event.type) {
    case 'start-file':
      return { ...state, phase: 'rendering', currentFile: event.filename };
    case 'finish-file': {
      const completed = Math.min(state.total, state.completed + 1);
      return {
        ...state,
        phase: 'rendering',
        completed,
        currentFile: null,
        files: [...state.files, { filename: event.filename, bytes: event.bytes }],
        totalBytes: state.totalBytes + event.bytes,
        // Reserve the last 5% for archiving so 100% means downloadable.
        percent: state.total > 0 ? Math.round((completed / state.total) * 95) : 95,
      };
    }
    case 'archiving':
      return {
        ...state,
        phase: 'archiving',
        currentFile: null,
        percent: Math.max(state.percent, 95),
      };
    case 'done':
      return { ...state, phase: 'done', currentFile: null, percent: 100 };
    case 'failed':
      return { ...state, phase: 'failed', currentFile: null, error: event.error };
    case 'cancelled':
      return { ...state, phase: 'cancelled', currentFile: null };
  }
}

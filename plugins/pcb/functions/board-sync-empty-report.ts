import type { SyncReport } from './board-sync';

export const emptyReport = (): SyncReport => ({
  added: [],
  removed: [],
  changed: [],
  unchanged: [],
  keptExtra: [],
  warnings: [],
});

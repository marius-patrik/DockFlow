import type { SchematicHistory } from './schematic-view';

export function undoHistory(history: SchematicHistory): SchematicHistory {
  return history.index > 0 ? { ...history, index: history.index - 1 } : history;
}

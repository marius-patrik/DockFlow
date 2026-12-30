import type { SchematicHistory } from './schematic-view';

export function redoHistory(history: SchematicHistory): SchematicHistory {
  return history.index < history.steps.length - 1
    ? { ...history, index: history.index + 1 }
    : history;
}

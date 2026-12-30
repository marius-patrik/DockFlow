import type { SchematicHistory } from './schematic-view';

export function historyState(history: SchematicHistory): {
  label: string;
  canUndo: boolean;
  canRedo: boolean;
  labels: string[];
  index: number;
} {
  return {
    label: history.steps[history.index]?.label ?? '',
    canUndo: history.index > 0,
    canRedo: history.index < history.steps.length - 1,
    labels: history.steps.map((step) => step.label),
    index: history.index,
  };
}

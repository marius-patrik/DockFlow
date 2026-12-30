import type { Schematic } from '../schematic';
import { HISTORY_CAP, type SchematicHistory } from './schematic-view';

export function pushHistory(
  history: SchematicHistory,
  label: string,
  schematic: Schematic,
): SchematicHistory {
  const steps = [...history.steps.slice(0, history.index + 1), { label, schematic }];
  const trimmed = steps.length > HISTORY_CAP ? steps.slice(steps.length - HISTORY_CAP) : steps;
  return { steps: trimmed, index: trimmed.length - 1 };
}

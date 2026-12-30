import type { Schematic } from '../schematic';
import type { SchematicHistory } from './schematic-view';

export function emptyHistory(schematic: Schematic, label = 'Open schematic'): SchematicHistory {
  return { steps: [{ label, schematic }], index: 0 };
}

import type { Schematic } from '../schematic';
import { selected } from './selected';

export function deleteSelection(schematic: Schematic, uuids: string[]): Schematic {
  const ids = selected(uuids);
  return {
    ...schematic,
    symbols: schematic.symbols.filter((placed) => !ids.has(placed.uuid)),
    wires: schematic.wires.filter((wire) => !ids.has(wire.uuid)),
    labels: schematic.labels.filter((label) => !ids.has(label.uuid)),
    junctions: schematic.junctions.filter((junction) => !ids.has(junction.uuid)),
    noConnects: schematic.noConnects.filter((nc) => !ids.has(nc.uuid)),
  };
}

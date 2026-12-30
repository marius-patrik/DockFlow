import type { Schematic, Wire } from './schematic';

export function replaceWire(schematic: Schematic, wire: Wire): Schematic {
  return {
    ...schematic,
    wires: schematic.wires.map((candidate) => (candidate.uuid === wire.uuid ? wire : candidate)),
  };
}

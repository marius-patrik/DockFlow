import type { Schematic, Wire } from './schematic';

export function findWire(schematic: Schematic, uuid: string): Wire {
  const wire = schematic.wires.find((candidate) => candidate.uuid === uuid);
  if (!wire) throw new Error('Wire not found');
  return wire;
}

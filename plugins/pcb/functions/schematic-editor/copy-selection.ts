import { newUuid, nextReference, type PlacedSymbol, type Schematic } from '../schematic';
import type { CopyResult } from './schematic-editor-types';
import { selected } from './selected';

export function copySelection(
  schematic: Schematic,
  uuids: string[],
  options: { dx?: number; dy?: number; keepAnnotation?: boolean } = {},
): CopyResult {
  const ids = selected(uuids);
  const dx = options.dx ?? 5.08;
  const dy = options.dy ?? 5.08;
  const newUuids: string[] = [];
  let working: Schematic = { ...schematic, symbols: [...schematic.symbols] };
  const symbols: PlacedSymbol[] = [];
  for (const placed of schematic.symbols) {
    if (!ids.has(placed.uuid)) continue;
    const uuid = newUuid();
    newUuids.push(uuid);
    const reference = options.keepAnnotation
      ? placed.reference
      : placed.reference.startsWith('#')
        ? placed.reference
        : nextReference(working, placed.reference.replace(/\d+$/, '') || 'U');
    const copy: PlacedSymbol = {
      ...placed,
      uuid,
      reference,
      x: placed.x + dx,
      y: placed.y + dy,
      ...(placed.fields ? { fields: placed.fields.map((field) => ({ ...field })) } : {}),
    };
    symbols.push(copy);
    working = { ...working, symbols: [...working.symbols, copy] };
  }
  const wires = schematic.wires
    .filter((wire) => ids.has(wire.uuid))
    .map((wire) => {
      const uuid = newUuid();
      newUuids.push(uuid);
      return {
        uuid,
        points: wire.points.map(([x, y]) => [x + dx, y + dy] as [number, number]),
      };
    });
  const labels = schematic.labels
    .filter((label) => ids.has(label.uuid))
    .map((label) => {
      const uuid = newUuid();
      newUuids.push(uuid);
      return { ...label, uuid, x: label.x + dx, y: label.y + dy };
    });
  const junctions = schematic.junctions
    .filter((junction) => ids.has(junction.uuid))
    .map((junction) => {
      const uuid = newUuid();
      newUuids.push(uuid);
      return { uuid, x: junction.x + dx, y: junction.y + dy };
    });
  const noConnects = schematic.noConnects
    .filter((nc) => ids.has(nc.uuid))
    .map((nc) => {
      const uuid = newUuid();
      newUuids.push(uuid);
      return { uuid, x: nc.x + dx, y: nc.y + dy };
    });
  return {
    schematic: {
      ...schematic,
      symbols: [...schematic.symbols, ...symbols],
      wires: [...schematic.wires, ...wires],
      labels: [...schematic.labels, ...labels],
      junctions: [...schematic.junctions, ...junctions],
      noConnects: [...schematic.noConnects, ...noConnects],
    },
    newUuids,
  };
}

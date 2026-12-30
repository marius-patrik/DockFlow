import {
  compileNets,
  emptySchematic,
  newUuid,
  type Schematic,
  type SheetInstance,
} from '../schematic';
import { addSheet } from './add-sheet';
import { clone } from './clone';

/**
 * Move the selected symbols (and wires/labels touching only them) into
 * a new subsheet. Nets crossing the boundary gain a hierarchical label
 * inside and a sheet pin outside, wired to the original net name.
 */
export function createSheetFromSelection(
  schematic: Schematic,
  symbolUuids: string[],
  name: string,
): { schematic: Schematic; sheet: SheetInstance; moved: number } {
  const selected = schematic.symbols.filter((symbol) => symbolUuids.includes(symbol.uuid));
  if (!selected.length) throw new Error('Select at least one symbol');
  const nets = compileNets(schematic);
  const selectedRefs = new Set(selected.map((symbol) => symbol.reference));
  const crossing = nets.filter(
    (net) =>
      net.pins.some((pin) => selectedRefs.has(pin.reference)) &&
      net.pins.some((pin) => !selectedRefs.has(pin.reference)),
  );
  const sub = emptySchematic();
  sub.symbols = clone(selected);
  const minX = Math.min(...selected.map((symbol) => symbol.x));
  const minY = Math.min(...selected.map((symbol) => symbol.y));
  for (const symbol of sub.symbols) {
    symbol.x = symbol.x - minX + 50.8;
    symbol.y = symbol.y - minY + 50.8;
  }
  crossing.forEach((net, index) => {
    sub.labels.push({
      uuid: newUuid(),
      text: net.name,
      x: 25.4,
      y: 50.8 + index * 7.62,
      kind: 'hierarchical_label',
      shape: 'bidirectional',
    });
  });
  const { schematic: withSheet, sheet } = addSheet(schematic, {
    name,
    x: minX,
    y: minY,
    document: sub,
  });
  const next = clone(withSheet);
  next.symbols = next.symbols.filter((symbol) => !symbolUuids.includes(symbol.uuid));
  const placed = next.sheets.find((candidate) => candidate.uuid === sheet.uuid) as SheetInstance;
  crossing.forEach((net, index) => {
    const pinY = placed.y + 7.62 + index * 7.62;
    const existingPin = placed.pins.find((pin) => pin.name === net.name);
    if (existingPin) {
      existingPin.x = placed.x;
      existingPin.y = pinY;
    } else {
      placed.pins.push({
        uuid: newUuid(),
        name: net.name,
        shape: 'bidirectional',
        x: placed.x,
        y: pinY,
      });
    }
    next.labels.push({
      uuid: newUuid(),
      text: net.name,
      x: placed.x - 2.54,
      y: pinY,
      kind: 'label',
    });
  });
  return { schematic: next, sheet: placed, moved: selected.length };
}

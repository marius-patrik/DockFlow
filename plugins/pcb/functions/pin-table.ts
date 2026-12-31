import { compileNets, placedPins, type Schematic, symbolDefFor } from './schematic';
import type { PinTableRow } from './schematic-symbols';
import { symbolPinsFor } from './symbol-library';

/** Pin table for a placed symbol: definition data + compiled net per pin. */
export function pinTable(schematic: Schematic, uuid: string): PinTableRow[] {
  const placed = schematic.symbols.find((symbol) => symbol.uuid === uuid);
  if (!placed) return [];
  const def = symbolDefFor(schematic, placed.libId);
  if (!def) return [];
  const nets = compileNets(schematic);
  const sheetPins = new Map(placedPins(schematic, placed).map((pin) => [pin.number, pin]));
  const noConnects = new Set(
    schematic.noConnects.map((nc) => `${Math.round(nc.x * 1000)},${Math.round(nc.y * 1000)}`),
  );
  return symbolPinsFor(def, placed.unit ?? 1, placed.bodyStyle ?? 1).map((pin) => {
    const sheet = sheetPins.get(pin.number);
    const net = nets.find((candidate) =>
      candidate.pins.some(
        (entry) => entry.reference === placed.reference && entry.pin === pin.number,
      ),
    );
    return {
      number: pin.number,
      name: pin.name,
      electricalType: pin.electricalType,
      graphicStyle: pin.graphicStyle ?? 'line',
      hidden: pin.hidden ?? false,
      alternates: pin.alternates ?? [],
      x: sheet?.x ?? placed.x,
      y: sheet?.y ?? placed.y,
      net: net && (net.pins.length > 1 || net.labels.length > 0) ? net.name : null,
      noConnect: sheet
        ? noConnects.has(`${Math.round(sheet.x * 1000)},${Math.round(sheet.y * 1000)}`)
        : false,
    };
  });
}

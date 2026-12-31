import type { EditableSymbol } from './symbol-editor-types';

/** Pin table as TSV: number, name, type, style, unit, x, y, angle, length. */
export function pinTableTsv(symbol: EditableSymbol): string {
  const header = 'number\tname\ttype\tstyle\tunit\tx\ty\tangle\tlength';
  const rows = symbol.pins.map((pin) =>
    [
      pin.number,
      pin.name,
      pin.electricalType,
      pin.graphicStyle,
      pin.unit,
      pin.x,
      pin.y,
      pin.angle,
      pin.length,
    ].join('\t'),
  );
  return [header, ...rows].join('\n');
}

import { serializeSymbolLibrary } from '../library-files';
import { parseSexpr } from '../sexpr';
import { type PinElectricalType, parseSymbolLibrary } from '../symbol-library';
import type { EditableSymbol, EditorPin, PinGraphicStyle } from './part-01';
import {
  createSymbol,
  defFromEditable,
  editableFromDef,
  editorPin,
  GRID,
  PIN_ELECTRICAL_TYPES,
  PIN_GRAPHIC_STYLES,
  resolveSymbol,
  snapGrid,
} from './part-01';

/**
 * Apply an edited pin table. Rows match by number (position/geometry kept
 * unless columns carry values); unknown numbers create pins; rows removed
 * from the table delete their pins. Header row is optional.
 */
export function applyPinTable(symbol: EditableSymbol, tsv: string): EditableSymbol {
  const lines = tsv
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const rows = lines.filter((line) => !line.toLowerCase().startsWith('number'));
  const byNumber = new Map(symbol.pins.map((pin) => [pin.number, pin]));
  const pins: EditorPin[] = rows.map((line, index) => {
    const cells = line.split(/[\t,;]/).map((cell) => cell.trim());
    const [number = String(index + 1), name = '~', type, style, unit, x, y, angle, length] = cells;
    const existing = byNumber.get(number);
    const fallback = editorPin({
      number,
      name,
      x: -7.62,
      y: snapGrid(-2.54 * index),
      angle: 180,
      length: 2.54,
      electricalType: 'passive',
    });
    const base = existing ?? fallback;
    const num = (value: string | undefined, fallbackValue: number) => {
      const parsed = Number(value);
      return value !== undefined && value !== '' && Number.isFinite(parsed)
        ? parsed
        : fallbackValue;
    };
    return {
      ...base,
      number,
      name: name || '~',
      electricalType: (PIN_ELECTRICAL_TYPES as string[]).includes(type ?? '')
        ? (type as PinElectricalType)
        : base.electricalType,
      graphicStyle: (PIN_GRAPHIC_STYLES as readonly string[]).includes(style ?? '')
        ? (style as PinGraphicStyle)
        : base.graphicStyle,
      unit: Math.max(0, Math.floor(num(unit, base.unit))),
      x: num(x, base.x),
      y: num(y, base.y),
      angle: num(angle, base.angle),
      length: num(length, base.length),
    };
  });
  return { ...symbol, pins };
}

export function sortPins(
  symbol: EditableSymbol,
  by: 'number' | 'name' | 'position',
): EditableSymbol {
  const numeric = (value: string) => {
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) ? parsed : Number.MAX_SAFE_INTEGER;
  };
  const pins = [...symbol.pins].sort((a, b) =>
    by === 'name'
      ? a.name.localeCompare(b.name)
      : by === 'position'
        ? b.y - a.y || a.x - b.x
        : numeric(a.number) - numeric(b.number) || a.number.localeCompare(b.number),
  );
  return { ...symbol, pins };
}

export interface ParsedPin {
  number: string;
  name: string;
  electricalType: PinElectricalType;
}

/**
 * Datasheet pin-list import: one pin per line, `1 VCC power_in`,
 * `VCC 1`, `1,VCC`, or `A1 GPIO0 bidirectional`. A trailing known
 * electrical type is honoured; header lines are skipped.
 */
export function parsePinList(text: string): ParsedPin[] {
  const pins: ParsedPin[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const cells = rawLine
      .split(/[\t,;| ]+/)
      .map((cell) => cell.trim())
      .filter(Boolean);
    if (cells.length < 2) continue;
    if (/^(pin|number|name|no\.?)$/i.test(cells[0] as string)) continue;
    let electricalType: PinElectricalType = 'passive';
    const last = cells[cells.length - 1] as string;
    if ((PIN_ELECTRICAL_TYPES as string[]).includes(last) && cells.length > 2) {
      electricalType = last as PinElectricalType;
      cells.pop();
    }
    const [first, second] = cells as [string, string];
    const numberFirst = /^[A-Za-z]{0,2}\d+$/.test(first) && !/^\d+$/.test(second);
    pins.push(
      numberFirst
        ? { number: first, name: second, electricalType }
        : { number: second, name: first, electricalType },
    );
  }
  return pins;
}

export function symbolFromPinList(name: string, text: string, library = 'User'): EditableSymbol {
  const parsed = parsePinList(text);
  const symbol = createSymbol({ name, library, pinCount: parsed.length });
  return {
    ...symbol,
    pins: symbol.pins.map((pin, index) => ({
      ...pin,
      number: parsed[index]?.number ?? pin.number,
      name: parsed[index]?.name ?? pin.name,
      electricalType: parsed[index]?.electricalType ?? pin.electricalType,
      nameVisible: true,
    })),
  };
}

export interface SymbolIssue {
  severity: 'error' | 'warning';
  rule: string;
  message: string;
  pin?: string | undefined;
}

/** Pin checker + KLC-style symbol checker with severities. */
export function checkSymbol(symbol: EditableSymbol, library: EditableSymbol[] = []): SymbolIssue[] {
  const issues: SymbolIssue[] = [];
  const error = (rule: string, message: string, pin?: string) =>
    issues.push({ severity: 'error', rule, message, pin });
  const warning = (rule: string, message: string, pin?: string) =>
    issues.push({ severity: 'warning', rule, message, pin });
  if (!/^[A-Za-z0-9_+.-]+$/.test(symbol.name))
    error('name', `Invalid symbol name "${symbol.name}"`);
  if (!/^[A-Za-z#]+$/.test(symbol.referencePrefix))
    error('reference', `Reference prefix "${symbol.referencePrefix}" must be letters`);
  if (symbol.extends && library.length > 0 && !library.some((s) => s.libId === symbol.extends))
    error('extends', `Parent symbol ${symbol.extends} not found in library`);
  const resolved = resolveSymbol(symbol, library);
  if (resolved.pins.length === 0) error('pins', 'Symbol has no pins');
  const seen = new Map<string, EditorPin>();
  for (const pin of resolved.pins) {
    const key = `${pin.unit}:${pin.bodyStyle}:${pin.number}`;
    if (seen.has(key)) error('pin-duplicate', `Duplicate pin number ${pin.number}`, pin.number);
    seen.set(key, pin);
    if (!pin.number.trim()) error('pin-number', 'Pin with empty number', pin.number);
    if (!pin.name.trim()) warning('pin-name', `Pin ${pin.number} has no name`, pin.number);
    if (
      Math.abs(pin.x / GRID - Math.round(pin.x / GRID)) > 0.01 ||
      Math.abs(pin.y / GRID - Math.round(pin.y / GRID)) > 0.01
    )
      warning('pin-grid', `Pin ${pin.number} is off the 1.27 mm grid`, pin.number);
    if (pin.length <= 0)
      error('pin-length', `Pin ${pin.number} has non-positive length`, pin.number);
    if (
      (pin.electricalType === 'power_in' || pin.electricalType === 'power_out') &&
      pin.name === '~'
    )
      warning('power-name', `Power pin ${pin.number} should be named for its net`, pin.number);
    const alternateNames = new Set<string>();
    for (const alternate of pin.alternates) {
      if (alternateNames.has(alternate.name))
        error(
          'pin-alternate',
          `Duplicate alternate ${alternate.name} on pin ${pin.number}`,
          pin.number,
        );
      alternateNames.add(alternate.name);
    }
  }
  if (!symbol.description.trim()) warning('description', 'Missing description (KLC)');
  if (!symbol.keywords.trim()) warning('keywords', 'Missing keywords (KLC)');
  if (!symbol.footprint.trim() && symbol.footprintFilters.length === 0)
    warning('footprint', 'No footprint or footprint filters');
  if (!symbol.datasheet.trim() || symbol.datasheet === '~')
    warning('datasheet', 'No datasheet link');
  const fieldNames = new Set<string>();
  for (const field of symbol.fields) {
    if (fieldNames.has(field.name)) error('field-duplicate', `Duplicate field ${field.name}`);
    fieldNames.add(field.name);
  }
  return issues;
}

export interface FieldsTableRow {
  libId: string;
  reference: string;
  value: string;
  footprint: string;
  datasheet: string;
  description: string;
  keywords: string;
  pinCount: number;
}

/** Symbol fields table across a whole library. */
export function fieldsTable(symbols: EditableSymbol[]): FieldsTableRow[] {
  return symbols.map((symbol) => ({
    libId: symbol.libId,
    reference: symbol.referencePrefix,
    value: symbol.name,
    footprint: symbol.footprint,
    datasheet: symbol.datasheet,
    description: symbol.description,
    keywords: symbol.keywords,
    pinCount: symbol.pins.length,
  }));
}

export function copySymbolToLibrary(symbol: EditableSymbol, library: string): EditableSymbol {
  const name = library.trim() || 'User';
  return { ...structuredClone(symbol), libId: `${name}:${symbol.name}` };
}

/** Export symbols as a `.kicad_sym` library file (derived symbols resolved). */
export function exportSymbolLibrary(symbols: EditableSymbol[]): string {
  return serializeSymbolLibrary(
    symbols.map((symbol) => defFromEditable(resolveSymbol(symbol, symbols))),
  );
}

export function importSymbolLibrary(text: string): EditableSymbol[] {
  return parseSymbolLibrary(parseSexpr(text)).map(editableFromDef);
}

export function symbolBounds(symbol: EditableSymbol): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const pin of symbol.pins) {
    xs.push(pin.x);
    ys.push(pin.y);
  }
  for (const graphic of symbol.graphics) {
    for (const [x, y] of graphic.points) {
      xs.push(x - (graphic.radius ?? 0), x + (graphic.radius ?? 0));
      ys.push(y - (graphic.radius ?? 0), y + (graphic.radius ?? 0));
    }
  }
  if (xs.length === 0) return { minX: -5.08, minY: -5.08, maxX: 5.08, maxY: 5.08 };
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  };
}

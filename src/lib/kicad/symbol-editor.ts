/**
 * Symbol editor engine (slice 12, parity §3): editable symbol model over
 * the slice-1 `SymbolDef`, derived symbols, DIP/QFP/BGA wizards, pin-table
 * TSV bulk editing, datasheet pin-list import, KLC-style checker, library
 * tree/search, fields table, and copy/export between libraries.
 * Coordinates are KiCad millimetres, Y up, 1.27 mm grid.
 */
import type { PartialUndefined } from '../omit-undefined';
import { serializeSymbolLibrary } from './library-files';
import { parseSexpr } from './sexpr';
import {
  BUILTIN_SYMBOLS,
  type PinElectricalType,
  parseSymbolLibrary,
  type SymbolDef,
  type SymbolPin,
  symbolUnitCount,
} from './symbol-library';

export const PIN_ELECTRICAL_TYPES: PinElectricalType[] = [
  'input',
  'output',
  'bidirectional',
  'tri_state',
  'passive',
  'free',
  'unspecified',
  'power_in',
  'power_out',
  'open_collector',
  'open_emitter',
  'no_connect',
];

export const PIN_GRAPHIC_STYLES = [
  'line',
  'inverted',
  'clock',
  'inverted_clock',
  'input_low',
  'clock_low',
  'output_low',
  'edge_clock_high',
  'non_logic',
] as const;
export type PinGraphicStyle = (typeof PIN_GRAPHIC_STYLES)[number];

export interface PinAlternate {
  name: string;
  electricalType: PinElectricalType;
  graphicStyle: PinGraphicStyle;
}

export interface EditorPin
  extends Omit<SymbolPin, 'alternates' | 'graphicStyle' | 'unit' | 'bodyStyle'> {
  graphicStyle: PinGraphicStyle;
  /** 0 = common to all units, 1..n = that unit only. */
  unit: number;
  /** 1 = normal body, 2 = De Morgan alternate body. */
  bodyStyle: 1 | 2;
  nameSize: number;
  numberSize: number;
  nameVisible: boolean;
  numberVisible: boolean;
  alternates: PinAlternate[];
}

export type GraphicFill = 'none' | 'foreground' | 'background';
export type GraphicStrokeStyle = 'default' | 'solid' | 'dash' | 'dot' | 'dash_dot';

export interface EditorGraphic {
  type: 'rectangle' | 'line' | 'circle' | 'arc' | 'polygon' | 'bezier' | 'text';
  points: Array<[number, number]>;
  radius?: number | undefined;
  startAngle?: number | undefined;
  endAngle?: number | undefined;
  text?: string | undefined;
  size?: number | undefined;
  fill: GraphicFill;
  strokeWidth: number;
  strokeStyle: GraphicStrokeStyle;
  unit: number;
  bodyStyle: 1 | 2;
}

export interface SymbolField {
  name: string;
  value: string;
  visible: boolean;
  x: number;
  y: number;
  size: number;
  bold: boolean;
  italic: boolean;
}

export interface EditableSymbol {
  libId: string;
  name: string;
  referencePrefix: string;
  description: string;
  keywords: string;
  datasheet: string;
  footprint: string;
  footprintFilters: string[];
  /** Parent libId for a derived symbol; pins/graphics inherit on resolve. */
  extends?: string | undefined;
  unitCount: number;
  fields: SymbolField[];
  pins: EditorPin[];
  graphics: EditorGraphic[];
}

const GRID = 1.27;
const snapGrid = (value: number) => Math.round(value / GRID) * GRID;

export function defaultFields(symbol: {
  name: string;
  referencePrefix: string;
  footprint: string;
  datasheet: string;
  description: string;
}): SymbolField[] {
  const field = (name: string, value: string, y: number, visible: boolean): SymbolField => ({
    name,
    value,
    visible,
    x: 0,
    y,
    size: 1.27,
    bold: false,
    italic: false,
  });
  return [
    field('Reference', symbol.referencePrefix, 5.08, true),
    field('Value', symbol.name, -5.08, true),
    field('Footprint', symbol.footprint, -7.62, false),
    field('Datasheet', symbol.datasheet || '~', -10.16, false),
    field('Description', symbol.description, -12.7, false),
  ];
}

const editorPin = (pin: SymbolPin): EditorPin => ({
  ...pin,
  graphicStyle: (PIN_GRAPHIC_STYLES as readonly string[]).includes(pin.graphicStyle ?? '')
    ? (pin.graphicStyle as PinGraphicStyle)
    : 'line',
  unit: pin.unit ?? 0,
  bodyStyle: pin.bodyStyle ?? 1,
  nameSize: 1.27,
  numberSize: 1.27,
  nameVisible: pin.name !== '~' && !pin.hidden,
  numberVisible: true,
  alternates: (pin.alternates ?? []).map((name) => ({
    name,
    electricalType: pin.electricalType,
    graphicStyle: 'line' as const,
  })),
});

export function editableFromDef(def: SymbolDef): EditableSymbol {
  const base = {
    name: def.name,
    referencePrefix: def.referencePrefix,
    footprint: def.footprint,
    datasheet: def.datasheet ?? '~',
    description: def.description,
  };
  return {
    libId: def.libId,
    ...base,
    keywords: def.keywords,
    footprintFilters: def.footprintFilters ?? [],
    unitCount: symbolUnitCount(def),
    fields: defaultFields(base),
    pins: def.pins.map(editorPin),
    graphics: def.graphics.map((graphic): EditorGraphic => {
      const common = {
        fill: 'none' as GraphicFill,
        strokeWidth: 0,
        strokeStyle: 'default' as GraphicStrokeStyle,
        unit: graphic.unit ?? 0,
        bodyStyle: graphic.bodyStyle ?? (1 as const),
      };
      switch (graphic.type) {
        case 'rectangle':
          return {
            ...common,
            type: 'rectangle',
            points: [
              [graphic.x1, graphic.y1],
              [graphic.x2, graphic.y2],
            ],
          };
        case 'line':
          return { ...common, type: 'line', points: graphic.points };
        case 'circle':
          return {
            ...common,
            type: 'circle',
            points: [[graphic.x, graphic.y]],
            radius: graphic.radius,
          };
        case 'arc':
          return {
            ...common,
            type: 'arc',
            points: [[graphic.x, graphic.y]],
            radius: graphic.radius,
            startAngle: graphic.startAngle,
            endAngle: graphic.endAngle,
          };
        case 'text':
          return {
            ...common,
            type: 'text',
            points: [[graphic.x, graphic.y]],
            text: graphic.text,
            size: graphic.size,
          };
        default:
          return { ...common, type: 'line', points: [] };
      }
    }),
  };
}

/** Strip editor-only data back to the interchange model for serialisation. */
export function defFromEditable(symbol: EditableSymbol): SymbolDef {
  return {
    libId: symbol.libId,
    name: symbol.name,
    referencePrefix: symbol.referencePrefix,
    description: symbol.description,
    keywords: symbol.keywords,
    footprint: symbol.footprint,
    ...(symbol.datasheet && symbol.datasheet !== '~' ? { datasheet: symbol.datasheet } : {}),
    ...(symbol.footprintFilters.length ? { footprintFilters: symbol.footprintFilters } : {}),
    pins: symbol.pins.map((pin) => ({
      number: pin.number,
      name: pin.name,
      x: pin.x,
      y: pin.y,
      angle: pin.angle,
      length: pin.length,
      electricalType: pin.electricalType,
      ...(pin.unit ? { unit: pin.unit } : {}),
      ...(pin.bodyStyle === 2 ? { bodyStyle: 2 as const } : {}),
      ...(pin.graphicStyle !== 'line' ? { graphicStyle: pin.graphicStyle } : {}),
      ...(pin.alternates.length
        ? { alternates: pin.alternates.map((alternate) => alternate.name) }
        : {}),
    })),
    graphics: symbol.graphics.flatMap((graphic): SymbolDef['graphics'] => {
      const [first, second] = graphic.points;
      if (!first) return [];
      const tag = {
        ...(graphic.unit ? { unit: graphic.unit } : {}),
        ...(graphic.bodyStyle === 2 ? { bodyStyle: 2 as const } : {}),
      };
      switch (graphic.type) {
        case 'rectangle':
          return second
            ? [
                {
                  type: 'rectangle',
                  x1: first[0],
                  y1: first[1],
                  x2: second[0],
                  y2: second[1],
                  ...tag,
                },
              ]
            : [];
        case 'line':
        case 'polygon':
        case 'bezier':
          return [{ type: 'line', points: graphic.points, ...tag }];
        case 'circle':
          return [
            { type: 'circle', x: first[0], y: first[1], radius: graphic.radius ?? 1, ...tag },
          ];
        case 'arc':
          return [
            {
              type: 'arc',
              x: first[0],
              y: first[1],
              radius: graphic.radius ?? 1,
              startAngle: graphic.startAngle ?? 0,
              endAngle: graphic.endAngle ?? 90,
              ...tag,
            },
          ];
        case 'text':
          return [
            {
              type: 'text',
              x: first[0],
              y: first[1],
              text: graphic.text ?? '',
              size: graphic.size ?? 1.27,
              ...tag,
            },
          ];
        default:
          return [];
      }
    }),
  };
}

const bodyGraphic = (halfWidth: number, halfHeight: number): EditorGraphic => ({
  type: 'rectangle',
  points: [
    [-halfWidth, halfHeight],
    [halfWidth, -halfHeight],
  ],
  fill: 'background',
  strokeWidth: 0.254,
  strokeStyle: 'default',
  unit: 0,
  bodyStyle: 1,
});

function finishSymbol(
  partial: Omit<EditableSymbol, 'fields' | 'graphics'> & { graphics?: EditorGraphic[] },
): EditableSymbol {
  return {
    ...partial,
    graphics: partial.graphics ?? [],
    fields: defaultFields(partial),
  };
}

export interface CreateSymbolOptions {
  name: string;
  library?: string | undefined;
  referencePrefix?: string | undefined;
  pinCount?: number | undefined;
  unitCount?: number | undefined;
  description?: string | undefined;
}

/** New symbol: pins split left/right of a body rectangle, on the 1.27 grid. */
export function createSymbol(options: CreateSymbolOptions): EditableSymbol {
  const pinCount = Math.max(0, Math.min(512, Math.floor(options.pinCount ?? 2)));
  const unitCount = Math.max(1, Math.min(64, Math.floor(options.unitCount ?? 1)));
  const perSide = Math.ceil(pinCount / 2);
  const halfHeight = snapGrid(((perSide + 1) * 2.54) / 2);
  const halfWidth = 5.08;
  const pins: EditorPin[] = [];
  for (let index = 0; index < pinCount; index++) {
    const left = index < perSide;
    const row = left ? index : index - perSide;
    pins.push(
      editorPin({
        number: String(index + 1),
        name: `P${index + 1}`,
        x: left ? -halfWidth - 2.54 : halfWidth + 2.54,
        y: halfHeight - 2.54 * (row + 1),
        angle: left ? 180 : 0,
        length: 2.54,
        electricalType: 'passive',
      }),
    );
  }
  const library = options.library?.trim() || 'User';
  return finishSymbol({
    libId: `${library}:${options.name}`,
    name: options.name,
    referencePrefix: options.referencePrefix ?? 'U',
    description: options.description ?? '',
    keywords: '',
    datasheet: '~',
    footprint: '',
    footprintFilters: [],
    unitCount,
    pins: assignPinsToUnits(pins, unitCount),
    graphics: [bodyGraphic(halfWidth, halfHeight)],
  });
}

/** Contiguous pin chunks per unit; unitCount 1 keeps pins common (unit 0). */
export function assignPinsToUnits(pins: EditorPin[], unitCount: number): EditorPin[] {
  if (unitCount <= 1) return pins.map((pin) => ({ ...pin, unit: 0 }));
  const perUnit = Math.ceil(pins.length / unitCount);
  return pins.map((pin, index) => ({ ...pin, unit: Math.floor(index / perUnit) + 1 }));
}

export function unitPins(symbol: EditableSymbol, unit: number, bodyStyle: 1 | 2 = 1): EditorPin[] {
  return symbol.pins.filter(
    (pin) => pin.bodyStyle === bodyStyle && (pin.unit === 0 || pin.unit === unit),
  );
}

export type WizardKind = 'dip' | 'qfp' | 'bga';
export interface WizardOptions {
  kind: WizardKind;
  name: string;
  library?: string | undefined;
  /** DIP/QFP total pins; BGA uses rows × cols. */
  pinCount?: number | undefined;
  rows?: number | undefined;
  cols?: number | undefined;
  referencePrefix?: string | undefined;
}

/** JEDEC BGA row letters skip I, O, Q, S, X, Z. */
export function bgaRowLetter(row: number): string {
  const letters = 'ABCDEFGHJKLMNPRTUVWY';
  if (row < letters.length) return letters[row] as string;
  return `${bgaRowLetter(Math.floor(row / letters.length) - 1)}${letters[row % letters.length]}`;
}

export function wizardSymbol(options: WizardOptions): EditableSymbol {
  const library = options.library?.trim() || 'User';
  const pins: EditorPin[] = [];
  let halfWidth = 7.62;
  let halfHeight = 7.62;
  if (options.kind === 'bga') {
    const rows = Math.max(1, Math.min(64, options.rows ?? 8));
    const cols = Math.max(1, Math.min(64, options.cols ?? 8));
    halfHeight = snapGrid(((rows + 1) * 2.54) / 2);
    halfWidth = snapGrid(((cols + 1) * 2.54) / 2);
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        pins.push(
          editorPin({
            number: `${bgaRowLetter(row)}${col + 1}`,
            name: `${bgaRowLetter(row)}${col + 1}`,
            x: -halfWidth - 2.54,
            y: halfHeight - 2.54 * (row + 1),
            angle: 180,
            length: 2.54,
            electricalType: 'passive',
          }),
        );
      }
    }
  } else if (options.kind === 'qfp') {
    const total = Math.max(4, Math.min(512, Math.floor((options.pinCount ?? 32) / 4) * 4));
    const perSide = total / 4;
    halfWidth = halfHeight = snapGrid(((perSide + 1) * 2.54) / 2);
    for (let index = 0; index < total; index++) {
      const side = Math.floor(index / perSide); // 0 left, 1 bottom, 2 right, 3 top (CCW)
      const row = index % perSide;
      const along = -halfHeight + 2.54 * (row + 1);
      const positions: Array<[number, number, number]> = [
        [-halfWidth - 2.54, -along, 180],
        [along, -halfHeight - 2.54, 270],
        [halfWidth + 2.54, along, 0],
        [-along, halfHeight + 2.54, 90],
      ];
      const [x, y, angle] = positions[side] as [number, number, number];
      pins.push(
        editorPin({
          number: String(index + 1),
          name: `P${index + 1}`,
          x,
          y,
          angle,
          length: 2.54,
          electricalType: 'passive',
        }),
      );
    }
  } else {
    const total = Math.max(2, Math.min(128, Math.floor((options.pinCount ?? 8) / 2) * 2));
    const perSide = total / 2;
    halfHeight = snapGrid(((perSide + 1) * 2.54) / 2);
    halfWidth = 5.08;
    for (let index = 0; index < total; index++) {
      const left = index < perSide;
      const row = left ? index : total - 1 - index; // DIP: right side numbers bottom-up
      pins.push(
        editorPin({
          number: String(index + 1),
          name: `P${index + 1}`,
          x: left ? -halfWidth - 2.54 : halfWidth + 2.54,
          y: halfHeight - 2.54 * (row + 1),
          angle: left ? 180 : 0,
          length: 2.54,
          electricalType: 'passive',
        }),
      );
    }
  }
  return finishSymbol({
    libId: `${library}:${options.name}`,
    name: options.name,
    referencePrefix: options.referencePrefix ?? 'U',
    description: `${options.kind.toUpperCase()} ${pins.length}-pin symbol`,
    keywords: options.kind,
    datasheet: '~',
    footprint: '',
    footprintFilters: [],
    unitCount: 1,
    pins,
    graphics: [bodyGraphic(halfWidth, halfHeight)],
  });
}

/** Derived symbol: inherits parent pins/graphics, overrides identity/fields. */
export function deriveSymbol(
  parent: EditableSymbol,
  name: string,
  overrides: PartialUndefined<
    Pick<
      EditableSymbol,
      'description' | 'keywords' | 'datasheet' | 'footprint' | 'footprintFilters'
    >
  > = {},
): EditableSymbol {
  const library = parent.libId.includes(':') ? parent.libId.split(':')[0] : 'User';
  const definedOverrides = Object.fromEntries(
    Object.entries(overrides).filter(([, value]) => value !== undefined),
  );
  return {
    ...structuredClone(parent),
    libId: `${library}:${name}`,
    name,
    extends: parent.libId,
    pins: [],
    graphics: [],
    ...definedOverrides,
    fields: defaultFields({
      name,
      referencePrefix: parent.referencePrefix,
      footprint: overrides.footprint ?? parent.footprint,
      datasheet: overrides.datasheet ?? parent.datasheet,
      description: overrides.description ?? parent.description,
    }),
  };
}

/** Resolve a derived symbol against its library; own pins/graphics win. */
export function resolveSymbol(symbol: EditableSymbol, library: EditableSymbol[]): EditableSymbol {
  if (!symbol.extends) return symbol;
  const parent = library.find((candidate) => candidate.libId === symbol.extends);
  if (!parent) return symbol;
  const resolvedParent = resolveSymbol(parent, library);
  return {
    ...resolvedParent,
    ...symbol,
    extends: undefined,
    pins: symbol.pins.length > 0 ? symbol.pins : resolvedParent.pins,
    graphics: symbol.graphics.length > 0 ? symbol.graphics : resolvedParent.graphics,
    unitCount: symbol.unitCount || resolvedParent.unitCount,
  };
}

export interface LibraryTreeEntry {
  library: string;
  symbols: Array<{ libId: string; name: string; derived: boolean; pinCount: number }>;
}

export function libraryTree(symbols: EditableSymbol[]): LibraryTreeEntry[] {
  const groups = new Map<string, LibraryTreeEntry['symbols']>();
  for (const symbol of symbols) {
    const library = symbol.libId.includes(':') ? (symbol.libId.split(':')[0] as string) : 'User';
    const entries = groups.get(library) ?? [];
    entries.push({
      libId: symbol.libId,
      name: symbol.name,
      derived: Boolean(symbol.extends),
      pinCount: symbol.pins.length,
    });
    groups.set(library, entries);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([library, entries]) => ({
      library,
      symbols: entries.sort((a, b) => a.name.localeCompare(b.name)),
    }));
}

export function searchLibrary(symbols: EditableSymbol[], query: string): EditableSymbol[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return symbols;
  return symbols.filter((symbol) =>
    [
      symbol.libId,
      symbol.description,
      symbol.keywords,
      symbol.footprint,
      ...symbol.pins.map((p) => p.name),
    ]
      .join(' ')
      .toLowerCase()
      .includes(needle),
  );
}

export const builtinEditableSymbols = (): EditableSymbol[] => BUILTIN_SYMBOLS.map(editableFromDef);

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

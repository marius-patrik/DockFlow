/** Part 1 of 2 — split from ../symbol-editor.ts; entry re-exports all parts. */
import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import {
  BUILTIN_SYMBOLS,
  type PinElectricalType,
  type SymbolDef,
  type SymbolPin,
  symbolUnitCount,
} from '../symbol-library';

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

export const GRID = 1.27;
export const snapGrid = (value: number) => Math.round(value / GRID) * GRID;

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

export const editorPin = (pin: SymbolPin): EditorPin => ({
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

export const bodyGraphic = (halfWidth: number, halfHeight: number): EditorGraphic => ({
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

export function finishSymbol(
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

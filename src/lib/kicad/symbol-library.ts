/**
 * Symbol library model + built-in starter library (slice 1).
 * Coordinates are KiCad millimetres, Y up, pin at connection point.
 * Graphics are primitives the canvas renderer draws directly; the same
 * definitions serialise into `(lib_symbols ...)` / `.kicad_sym`.
 */
import {
  atom,
  childList,
  childLists,
  formatNumber,
  list,
  type SList,
  scalarAt,
  str,
} from './sexpr';

export type PinElectricalType =
  | 'input'
  | 'output'
  | 'bidirectional'
  | 'tri_state'
  | 'passive'
  | 'free'
  | 'unspecified'
  | 'power_in'
  | 'power_out'
  | 'open_collector'
  | 'open_emitter'
  | 'no_connect';

export interface SymbolPin {
  number: string;
  name: string;
  x: number;
  y: number;
  angle: number; // direction pin points away from body, degrees
  length: number;
  electricalType: PinElectricalType;
  /** 0/absent = common to all units, 1..n = that unit only. */
  unit?: number | undefined;
  /** 1/absent = normal body, 2 = De Morgan alternate body. */
  bodyStyle?: 1 | 2 | undefined;
  /** KiCad pin graphic style (`line`, `inverted`, `clock`, …). */
  graphicStyle?: string | undefined;
  hidden?: boolean | undefined;
  /** Alternate pin names (KiCad pin alternates). */
  alternates?: string[] | undefined;
}

export type SymbolGraphic = (
  | { type: 'rectangle'; x1: number; y1: number; x2: number; y2: number }
  | { type: 'line'; points: Array<[number, number]> }
  | { type: 'circle'; x: number; y: number; radius: number }
  | { type: 'arc'; x: number; y: number; radius: number; startAngle: number; endAngle: number }
  | { type: 'text'; x: number; y: number; text: string; size: number }
) & {
  /** 0/absent = common to all units, 1..n = that unit only. */
  unit?: number | undefined;
  /** 1/absent = normal body, 2 = De Morgan alternate body. */
  bodyStyle?: 1 | 2 | undefined;
};

export interface SymbolDef {
  /** Library-qualified id, e.g. `Device:R`. */
  libId: string;
  name: string;
  referencePrefix: string;
  description: string;
  keywords: string;
  footprint: string;
  datasheet?: string | undefined;
  footprintFilters?: string[] | undefined;
  pins: SymbolPin[];
  graphics: SymbolGraphic[];
}

/** Number of units in the package (1 for ordinary symbols). */
export function symbolUnitCount(def: SymbolDef): number {
  return Math.max(
    1,
    ...def.pins.map((pin) => pin.unit ?? 0),
    ...def.graphics.map((g) => g.unit ?? 0),
  );
}

/** Body styles the definition actually draws (always includes 1). */
export function symbolBodyStyles(def: SymbolDef): Array<1 | 2> {
  const hasAlternate =
    def.pins.some((pin) => pin.bodyStyle === 2) || def.graphics.some((g) => g.bodyStyle === 2);
  return hasAlternate ? [1, 2] : [1];
}

/**
 * Pins of one placed unit/body style. Common pins (unit 0) always show;
 * when the definition has no alternate drawing for the unit, style 1 is
 * used so a stale bodyStyle never hides every pin.
 */
export function symbolPinsFor(def: SymbolDef, unit = 1, bodyStyle: 1 | 2 = 1): SymbolPin[] {
  const inUnit = def.pins.filter((pin) => !pin.unit || pin.unit === unit);
  const styled = inUnit.filter((pin) => (pin.bodyStyle ?? 1) === bodyStyle);
  return styled.length > 0 ? styled : inUnit.filter((pin) => (pin.bodyStyle ?? 1) === 1);
}

/** Graphics of one placed unit/body style, same fallback as pins. */
export function symbolGraphicsFor(def: SymbolDef, unit = 1, bodyStyle: 1 | 2 = 1): SymbolGraphic[] {
  const inUnit = def.graphics.filter((graphic) => !graphic.unit || graphic.unit === unit);
  const styled = inUnit.filter((graphic) => (graphic.bodyStyle ?? 1) === bodyStyle);
  return styled.length > 0 ? styled : inUnit.filter((graphic) => (graphic.bodyStyle ?? 1) === 1);
}

const pin = (
  number: string,
  name: string,
  x: number,
  y: number,
  angle: number,
  electricalType: PinElectricalType = 'passive',
  length = 2.54,
): SymbolPin => ({ number, name, x, y, angle, length, electricalType });

/** Quad 2-input NAND: four gate units (normal + De Morgan) and a power unit. */
function quadNand(): SymbolDef {
  const gates: Array<[string, string, string]> = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['9', '10', '8'],
    ['12', '13', '11'],
  ];
  const pins: SymbolPin[] = [];
  const graphics: SymbolGraphic[] = [];
  gates.forEach(([a, b, out], index) => {
    const unit = index + 1;
    for (const bodyStyle of [1, 2] as const) {
      pins.push(
        {
          ...pin(a, 'A', -7.62, 1.27, 180, 'input'),
          unit,
          bodyStyle,
          graphicStyle: bodyStyle === 2 ? 'inverted' : 'line',
        },
        {
          ...pin(b, 'B', -7.62, -1.27, 180, 'input'),
          unit,
          bodyStyle,
          graphicStyle: bodyStyle === 2 ? 'inverted' : 'line',
        },
        {
          ...pin(out, 'Y', 5.08, 0, 0, 'output'),
          unit,
          bodyStyle,
          graphicStyle: bodyStyle === 1 ? 'inverted' : 'line',
        },
      );
      if (bodyStyle === 1) {
        graphics.push(
          {
            type: 'line',
            points: [
              [-5.08, 1.27],
              [-2.54, 1.27],
            ],
            unit,
            bodyStyle,
          },
          {
            type: 'line',
            points: [
              [-5.08, -1.27],
              [-2.54, -1.27],
            ],
            unit,
            bodyStyle,
          },
          {
            type: 'line',
            points: [
              [-2.54, 2.54],
              [-2.54, -2.54],
              [0, -2.54],
            ],
            unit,
            bodyStyle,
          },
          { type: 'arc', x: 0, y: 0, radius: 2.54, startAngle: -90, endAngle: 90, unit, bodyStyle },
          { type: 'circle', x: 3.175, y: 0, radius: 0.635, unit, bodyStyle },
          {
            type: 'line',
            points: [
              [3.81, 0],
              [5.08, 0],
            ],
            unit,
            bodyStyle,
          },
        );
      } else {
        graphics.push(
          {
            type: 'line',
            points: [
              [-5.08, 1.27],
              [-3.81, 1.27],
            ],
            unit,
            bodyStyle,
          },
          {
            type: 'line',
            points: [
              [-5.08, -1.27],
              [-3.81, -1.27],
            ],
            unit,
            bodyStyle,
          },
          { type: 'circle', x: -3.175, y: 1.27, radius: 0.635, unit, bodyStyle },
          { type: 'circle', x: -3.175, y: -1.27, radius: 0.635, unit, bodyStyle },
          {
            type: 'line',
            points: [
              [-2.54, 2.54],
              [-1.27, 0],
              [-2.54, -2.54],
              [0, -2.54],
              [2.54, 0],
              [0, 2.54],
              [-2.54, 2.54],
            ],
            unit,
            bodyStyle,
          },
          {
            type: 'line',
            points: [
              [2.54, 0],
              [5.08, 0],
            ],
            unit,
            bodyStyle,
          },
        );
      }
    }
  });
  pins.push(
    { ...pin('14', 'VCC', 0, 5.08, 90, 'power_in'), unit: 5 },
    { ...pin('7', 'GND', 0, -5.08, 270, 'power_in'), unit: 5 },
  );
  graphics.push({ type: 'rectangle', x1: -2.54, y1: 2.54, x2: 2.54, y2: -2.54, unit: 5 });
  return {
    libId: 'Logic:74HC00',
    name: '74HC00',
    referencePrefix: 'U',
    description: 'Quad 2-input NAND gate',
    keywords: 'nand gate logic quad 74hc00',
    footprint: 'Package_SO:SOIC-14_3.9x8.7mm_P1.27mm',
    datasheet: 'https://www.ti.com/lit/ds/symlink/sn74hc00.pdf',
    footprintFilters: ['SOIC*14*', 'DIP*14*'],
    pins,
    graphics,
  };
}

/** Built-in starter library; official KiCad libraries drop in as .kicad_sym. */
export const BUILTIN_SYMBOLS: SymbolDef[] = [
  {
    libId: 'Device:R',
    name: 'R',
    referencePrefix: 'R',
    description: 'Resistor',
    keywords: 'resistor',
    footprint: 'Resistor_SMD:R_0603_1608Metric',
    pins: [pin('1', '~', 0, 3.81, 90), pin('2', '~', 0, -3.81, 270)],
    graphics: [{ type: 'rectangle', x1: -1.016, y1: 2.54, x2: 1.016, y2: -2.54 }],
  },
  {
    libId: 'Device:C',
    name: 'C',
    referencePrefix: 'C',
    description: 'Capacitor',
    keywords: 'capacitor',
    footprint: 'Capacitor_SMD:C_0603_1608Metric',
    pins: [pin('1', '~', 0, 3.81, 90), pin('2', '~', 0, -3.81, 270)],
    graphics: [
      {
        type: 'line',
        points: [
          [-2.032, 0.762],
          [2.032, 0.762],
        ],
      },
      {
        type: 'line',
        points: [
          [-2.032, -0.762],
          [2.032, -0.762],
        ],
      },
      {
        type: 'line',
        points: [
          [0, 3.81],
          [0, 0.762],
        ],
      },
      {
        type: 'line',
        points: [
          [0, -0.762],
          [0, -3.81],
        ],
      },
    ],
  },
  {
    libId: 'Device:L',
    name: 'L',
    referencePrefix: 'L',
    description: 'Inductor',
    keywords: 'inductor coil',
    footprint: 'Inductor_SMD:L_0603_1608Metric',
    pins: [pin('1', '~', 0, 3.81, 90), pin('2', '~', 0, -3.81, 270)],
    graphics: [
      { type: 'arc', x: 0, y: 1.27, radius: 1.27, startAngle: 90, endAngle: 270 },
      { type: 'arc', x: 0, y: -1.27, radius: 1.27, startAngle: 90, endAngle: 270 },
      {
        type: 'line',
        points: [
          [0, 3.81],
          [0, 2.54],
        ],
      },
      {
        type: 'line',
        points: [
          [0, -2.54],
          [0, -3.81],
        ],
      },
    ],
  },
  {
    libId: 'Device:LED',
    name: 'LED',
    referencePrefix: 'D',
    description: 'Light emitting diode',
    keywords: 'led diode',
    footprint: 'LED_SMD:LED_0603_1608Metric',
    pins: [pin('2', 'K', 0, 3.81, 90), pin('1', 'A', 0, -3.81, 270)],
    graphics: [
      {
        type: 'line',
        points: [
          [-1.27, 1.27],
          [1.27, 1.27],
        ],
      },
      {
        type: 'line',
        points: [
          [-1.27, -1.27],
          [1.27, -1.27],
          [0, 1.27],
          [-1.27, -1.27],
        ],
      },
      {
        type: 'line',
        points: [
          [0, 3.81],
          [0, 1.27],
        ],
      },
      {
        type: 'line',
        points: [
          [0, -1.27],
          [0, -3.81],
        ],
      },
    ],
  },
  {
    libId: 'Device:D',
    name: 'D',
    referencePrefix: 'D',
    description: 'Diode',
    keywords: 'diode rectifier',
    footprint: 'Diode_SMD:D_SOD-123',
    pins: [pin('1', 'K', 0, 3.81, 90), pin('2', 'A', 0, -3.81, 270)],
    graphics: [
      {
        type: 'line',
        points: [
          [-1.27, 1.27],
          [1.27, 1.27],
        ],
      },
      {
        type: 'line',
        points: [
          [-1.27, -1.27],
          [1.27, -1.27],
          [0, 1.27],
          [-1.27, -1.27],
        ],
      },
      {
        type: 'line',
        points: [
          [0, 3.81],
          [0, 1.27],
        ],
      },
      {
        type: 'line',
        points: [
          [0, -1.27],
          [0, -3.81],
        ],
      },
    ],
  },
  {
    libId: 'Device:Q_NPN_BCE',
    name: 'Q_NPN_BCE',
    referencePrefix: 'Q',
    description: 'NPN transistor',
    keywords: 'transistor npn bjt',
    footprint: 'Package_TO_SOT_SMD:SOT-23',
    pins: [
      pin('1', 'B', -5.08, 0, 180, 'input'),
      pin('2', 'C', 2.54, 5.08, 90),
      pin('3', 'E', 2.54, -5.08, 270),
    ],
    graphics: [
      { type: 'circle', x: 0, y: 0, radius: 3.81 },
      {
        type: 'line',
        points: [
          [-5.08, 0],
          [-1.27, 0],
        ],
      },
      {
        type: 'line',
        points: [
          [-1.27, 2.54],
          [-1.27, -2.54],
        ],
      },
      {
        type: 'line',
        points: [
          [-1.27, 1.27],
          [2.54, 5.08],
        ],
      },
      {
        type: 'line',
        points: [
          [-1.27, -1.27],
          [2.54, -5.08],
        ],
      },
    ],
  },
  {
    libId: 'Amplifier_Operational:OPAMP',
    name: 'OPAMP',
    referencePrefix: 'U',
    description: 'Operational amplifier',
    keywords: 'opamp amplifier',
    footprint: 'Package_SO:SOIC-8_3.9x4.9mm_P1.27mm',
    pins: [
      pin('2', '-', -7.62, 2.54, 180, 'input'),
      pin('3', '+', -7.62, -2.54, 180, 'input'),
      pin('1', 'OUT', 7.62, 0, 0, 'output'),
      pin('7', 'V+', 0, 7.62, 90, 'power_in'),
      pin('4', 'V-', 0, -7.62, 270, 'power_in'),
    ],
    graphics: [
      {
        type: 'line',
        points: [
          [-5.08, 5.08],
          [-5.08, -5.08],
          [5.08, 0],
          [-5.08, 5.08],
        ],
      },
    ],
  },
  {
    libId: 'power:GND',
    name: 'GND',
    referencePrefix: '#PWR',
    description: 'Ground',
    keywords: 'ground power',
    footprint: '',
    pins: [pin('1', 'GND', 0, 0, 90, 'power_in', 0)],
    graphics: [
      {
        type: 'line',
        points: [
          [0, 0],
          [0, -1.27],
        ],
      },
      {
        type: 'line',
        points: [
          [-2.54, -1.27],
          [2.54, -1.27],
        ],
      },
      {
        type: 'line',
        points: [
          [-1.27, -2.54],
          [1.27, -2.54],
        ],
      },
      {
        type: 'line',
        points: [
          [-0.635, -3.81],
          [0.635, -3.81],
        ],
      },
    ],
  },
  {
    libId: 'power:VCC',
    name: 'VCC',
    referencePrefix: '#PWR',
    description: 'VCC power',
    keywords: 'vcc power supply',
    footprint: '',
    pins: [pin('1', 'VCC', 0, 0, 270, 'power_in', 0)],
    graphics: [
      {
        type: 'line',
        points: [
          [0, 0],
          [0, 2.54],
        ],
      },
      {
        type: 'line',
        points: [
          [-1.27, 2.54],
          [1.27, 2.54],
        ],
      },
    ],
  },
  {
    libId: 'Device:SW_Push',
    name: 'SW_Push',
    referencePrefix: 'SW',
    description: 'Push button switch',
    keywords: 'switch button',
    footprint: 'Button_Switch_SMD:SW_SPST_TL3342',
    pins: [pin('1', '~', -5.08, 0, 180), pin('2', '~', 5.08, 0, 0)],
    graphics: [
      { type: 'circle', x: -2.54, y: 0, radius: 0.635 },
      { type: 'circle', x: 2.54, y: 0, radius: 0.635 },
      {
        type: 'line',
        points: [
          [-2.54, 1.27],
          [2.54, 1.27],
        ],
      },
      {
        type: 'line',
        points: [
          [0, 1.27],
          [0, 2.54],
        ],
      },
    ],
  },
  quadNand(),
  {
    libId: 'power:PWR_FLAG',
    name: 'PWR_FLAG',
    referencePrefix: '#FLG',
    description: 'Power flag: marks a net as driven for ERC',
    keywords: 'power flag erc driven',
    footprint: '',
    pins: [pin('1', 'PWR_FLAG', 0, 0, 270, 'power_out', 0)],
    graphics: [
      {
        type: 'line',
        points: [
          [0, 0],
          [0, 1.27],
          [-1.27, 2.54],
          [1.27, 2.54],
          [0, 1.27],
        ],
      },
    ],
  },
  {
    libId: 'Jumper:NetTie_2',
    name: 'NetTie_2',
    referencePrefix: 'NT',
    description: 'Net tie, 2 pads',
    keywords: 'net tie jumper kelvin',
    footprint: 'NetTie:NetTie-2_SMD_Pad1.0mm',
    pins: [pin('1', '1', -5.08, 0, 180), pin('2', '2', 5.08, 0, 0)],
    graphics: [{ type: 'rectangle', x1: -2.54, y1: 1.27, x2: 2.54, y2: -1.27 }],
  },
  {
    libId: 'Jumper:Jumper_2_Bridged',
    name: 'Jumper_2_Bridged',
    referencePrefix: 'JP',
    description: 'Solder jumper, 2 pads, bridged',
    keywords: 'jumper solder bridge',
    footprint: 'Jumper:SolderJumper-2_P1.3mm_Open_TrianglePad1.0x1.5mm',
    pins: [pin('1', '1', -5.08, 0, 180), pin('2', '2', 5.08, 0, 0)],
    graphics: [
      {
        type: 'line',
        points: [
          [-2.54, 1.27],
          [2.54, 1.27],
          [2.54, -1.27],
          [-2.54, -1.27],
          [-2.54, 1.27],
        ],
      },
      {
        type: 'line',
        points: [
          [-2.54, 0],
          [2.54, 0],
        ],
      },
    ],
  },
  {
    libId: 'TestPoint:TestPoint',
    name: 'TestPoint',
    referencePrefix: 'TP',
    description: 'Test point',
    keywords: 'test point probe',
    footprint: 'TestPoint:TestPoint_Pad_D1.5mm',
    pins: [pin('1', '1', 0, -2.54, 270)],
    graphics: [{ type: 'circle', x: 0, y: 0, radius: 1.27 }],
  },
  {
    libId: 'Mechanical:MountingHole',
    name: 'MountingHole',
    referencePrefix: 'H',
    description: 'Mounting hole',
    keywords: 'mounting hole screw mechanical',
    footprint: 'MountingHole:MountingHole_3.2mm_M3',
    pins: [pin('1', '1', 0, -3.81, 270)],
    graphics: [
      { type: 'circle', x: 0, y: 0, radius: 2.54 },
      { type: 'circle', x: 0, y: 0, radius: 1.27 },
    ],
  },
  {
    libId: 'Graphic:Logo',
    name: 'Logo',
    referencePrefix: '#LOGO',
    description: 'Logo / graphic symbol (no electrical pins)',
    keywords: 'logo graphic artwork silkscreen',
    footprint: '',
    pins: [],
    graphics: [{ type: 'rectangle', x1: -5.08, y1: 5.08, x2: 5.08, y2: -5.08 }],
  },
];

export function searchSymbols(query: string, library: SymbolDef[] = BUILTIN_SYMBOLS): SymbolDef[] {
  const q = query.trim().toLowerCase();
  if (!q) return library;
  return library.filter((symbol) =>
    [symbol.libId, symbol.name, symbol.description, symbol.keywords]
      .join(' ')
      .toLowerCase()
      .includes(q),
  );
}

/** Parse a `.kicad_sym` library file into symbol definitions. */
export function parseSymbolLibrary(root: SList): SymbolDef[] {
  return childLists(root, 'symbol').map((node) => parseSymbolDef(node));
}

export function parseSymbolDef(node: SList): SymbolDef {
  const libId = scalarAt(node, 1) ?? 'Unknown';
  const name = libId.includes(':') ? (libId.split(':').pop() as string) : libId;
  const properties = new Map<string, string>();
  for (const property of childLists(node, 'property')) {
    const key = scalarAt(property, 1);
    const value = scalarAt(property, 2);
    if (key && value !== null) properties.set(key, value);
  }
  const pins: SymbolPin[] = [];
  const graphics: SymbolGraphic[] = [];
  const walk = (scope: SList, unit = 0, bodyStyle: 1 | 2 = 1) => {
    for (const child of scope.items) {
      if (child.kind !== 'list') continue;
      const head = child.items[0]?.kind === 'atom' ? child.items[0].value : null;
      if (head === 'pin') {
        const at = childList(child, 'at');
        const nameNode = childList(child, 'name');
        const numberNode = childList(child, 'number');
        const alternates = childLists(child, 'alternate')
          .map((alternate) => scalarAt(alternate, 1))
          .filter((name): name is string => Boolean(name));
        pins.push({
          number: numberNode ? (scalarAt(numberNode, 1) ?? '') : '',
          name: nameNode ? (scalarAt(nameNode, 1) ?? '~') : '~',
          x: Number(at ? scalarAt(at, 1) : 0) || 0,
          y: Number(at ? scalarAt(at, 2) : 0) || 0,
          angle: Number(at ? scalarAt(at, 3) : 0) || 0,
          length: Number(scalarAt(childList(child, 'length') ?? child, 1)) || 2.54,
          electricalType: (scalarAt(child, 1) as PinElectricalType) || 'passive',
          ...(unit ? { unit } : {}),
          ...(bodyStyle === 2 ? { bodyStyle } : {}),
          ...(scalarAt(child, 2) && scalarAt(child, 2) !== 'line'
            ? { graphicStyle: scalarAt(child, 2) as string }
            : {}),
          ...(childList(child, 'hide') ? { hidden: true } : {}),
          ...(alternates.length ? { alternates } : {}),
        });
      } else if (head === 'rectangle') {
        const start = childList(child, 'start');
        const end = childList(child, 'end');
        graphics.push({
          ...(unit ? { unit } : {}),
          ...(bodyStyle === 2 ? { bodyStyle } : {}),
          type: 'rectangle',
          x1: Number(start && scalarAt(start, 1)) || 0,
          y1: Number(start && scalarAt(start, 2)) || 0,
          x2: Number(end && scalarAt(end, 1)) || 0,
          y2: Number(end && scalarAt(end, 2)) || 0,
        });
      } else if (head === 'polyline') {
        const pts = childList(child, 'pts');
        const points = (pts ? childLists(pts, 'xy') : []).map(
          (xy) => [Number(scalarAt(xy, 1)) || 0, Number(scalarAt(xy, 2)) || 0] as [number, number],
        );
        if (points.length > 1)
          graphics.push({
            type: 'line',
            points,
            ...(unit ? { unit } : {}),
            ...(bodyStyle === 2 ? { bodyStyle } : {}),
          });
      } else if (head === 'circle') {
        const center = childList(child, 'center');
        graphics.push({
          ...(unit ? { unit } : {}),
          ...(bodyStyle === 2 ? { bodyStyle } : {}),
          type: 'circle',
          x: Number(center && scalarAt(center, 1)) || 0,
          y: Number(center && scalarAt(center, 2)) || 0,
          radius: Number(scalarAt(childList(child, 'radius') ?? child, 1)) || 1,
        });
      } else if (head === 'symbol') {
        // Unit sub-symbol: `Name_<unit>_<bodyStyle>` (unit 0 = common).
        const suffix = /_(\d+)_(\d+)$/.exec(scalarAt(child, 1) ?? '');
        walk(child, suffix ? Number(suffix[1]) : unit, suffix && Number(suffix[2]) === 2 ? 2 : 1);
      }
    }
  };
  walk(node);
  return {
    libId,
    name,
    referencePrefix: properties.get('Reference') ?? 'U',
    description: properties.get('Description') ?? '',
    keywords: properties.get('ki_keywords') ?? '',
    footprint: properties.get('Footprint') ?? '',
    ...(properties.get('Datasheet') && properties.get('Datasheet') !== '~'
      ? { datasheet: properties.get('Datasheet') }
      : {}),
    ...(properties.get('ki_fp_filters')
      ? {
          footprintFilters: (properties.get('ki_fp_filters') as string)
            .split(/\s+/)
            .filter(Boolean),
        }
      : {}),
    pins,
    graphics,
  };
}

/** Serialise a symbol definition as KiCad writes it in lib_symbols/.kicad_sym. */
export function symbolDefToSexpr(def: SymbolDef): SList {
  const property = (key: string, value: string, y: number) =>
    list(
      atom('property'),
      str(key),
      str(value),
      list(atom('at'), atom(0), atom(formatNumber(y)), atom(0)),
      list(atom('effects'), list(atom('font'), list(atom('size'), atom('1.27'), atom('1.27')))),
    );
  const pinToSexpr = (pin: SymbolPin) =>
    list(
      atom('pin'),
      atom(pin.electricalType),
      atom(pin.graphicStyle ?? 'line'),
      list(atom('at'), atom(formatNumber(pin.x)), atom(formatNumber(pin.y)), atom(pin.angle)),
      list(atom('length'), atom(formatNumber(pin.length))),
      ...(pin.hidden ? [atom('hide')] : []),
      list(
        atom('name'),
        str(pin.name),
        list(atom('effects'), list(atom('font'), list(atom('size'), atom('1.27'), atom('1.27')))),
      ),
      list(
        atom('number'),
        str(pin.number),
        list(atom('effects'), list(atom('font'), list(atom('size'), atom('1.27'), atom('1.27')))),
      ),
      ...(pin.alternates ?? []).map((alternate) =>
        list(atom('alternate'), str(alternate), atom(pin.electricalType), atom('line')),
      ),
    );
  // Group pins/graphics into `Name_<unit>_<bodyStyle>` sub-symbols; a plain
  // single-unit symbol keeps the historical `_1_1` (common unit 0 becomes 1
  // only when nothing is unit-specific, matching KiCad's own writing).
  const unitCount = symbolUnitCount(def);
  const groups = new Map<string, { unit: number; bodyStyle: 1 | 2; items: SList[] }>();
  const groupFor = (unit: number, bodyStyle: 1 | 2) => {
    const key = `${unit}_${bodyStyle}`;
    let group = groups.get(key);
    if (!group) {
      group = { unit, bodyStyle, items: [] };
      groups.set(key, group);
    }
    return group;
  };
  for (const graphic of def.graphics) {
    const unit = unitCount > 1 ? (graphic.unit ?? 0) : 1;
    groupFor(unit, graphic.bodyStyle ?? 1).items.push(graphicToSexpr(graphic));
  }
  for (const pin of def.pins) {
    const unit = unitCount > 1 ? (pin.unit ?? 0) : 1;
    groupFor(unit, pin.bodyStyle ?? 1).items.push(pinToSexpr(pin));
  }
  if (groups.size === 0) groupFor(1, 1);
  const units = [...groups.values()]
    .sort((a, b) => a.unit - b.unit || a.bodyStyle - b.bodyStyle)
    .map((group) =>
      list(atom('symbol'), str(`${def.name}_${group.unit}_${group.bodyStyle}`), ...group.items),
    );
  return list(
    atom('symbol'),
    str(def.libId),
    property('Reference', def.referencePrefix, 5.08),
    property('Value', def.name, -5.08),
    property('Footprint', def.footprint, -7.62),
    property('Datasheet', def.datasheet ?? '~', -10.16),
    property('Description', def.description, -12.7),
    ...(def.keywords ? [property('ki_keywords', def.keywords, -15.24)] : []),
    ...(def.footprintFilters?.length
      ? [property('ki_fp_filters', def.footprintFilters.join(' '), -17.78)]
      : []),
    ...units,
  );
}

function graphicToSexpr(graphic: SymbolGraphic): SList {
  const stroke = list(
    atom('stroke'),
    list(atom('width'), atom(0)),
    list(atom('type'), atom('default')),
  );
  const fill = list(atom('fill'), list(atom('type'), atom('none')));
  switch (graphic.type) {
    case 'rectangle':
      return list(
        atom('rectangle'),
        list(atom('start'), atom(formatNumber(graphic.x1)), atom(formatNumber(graphic.y1))),
        list(atom('end'), atom(formatNumber(graphic.x2)), atom(formatNumber(graphic.y2))),
        stroke,
        fill,
      );
    case 'line':
      return list(
        atom('polyline'),
        list(
          atom('pts'),
          ...graphic.points.map(([x, y]) =>
            list(atom('xy'), atom(formatNumber(x)), atom(formatNumber(y))),
          ),
        ),
        stroke,
        fill,
      );
    case 'circle':
      return list(
        atom('circle'),
        list(atom('center'), atom(formatNumber(graphic.x)), atom(formatNumber(graphic.y))),
        list(atom('radius'), atom(formatNumber(graphic.radius))),
        stroke,
        fill,
      );
    case 'arc': {
      const start: [number, number] = [
        graphic.x + graphic.radius * Math.cos((graphic.startAngle * Math.PI) / 180),
        graphic.y + graphic.radius * Math.sin((graphic.startAngle * Math.PI) / 180),
      ];
      const midAngle = ((graphic.startAngle + graphic.endAngle) / 2) * (Math.PI / 180);
      const mid: [number, number] = [
        graphic.x + graphic.radius * Math.cos(midAngle),
        graphic.y + graphic.radius * Math.sin(midAngle),
      ];
      const end: [number, number] = [
        graphic.x + graphic.radius * Math.cos((graphic.endAngle * Math.PI) / 180),
        graphic.y + graphic.radius * Math.sin((graphic.endAngle * Math.PI) / 180),
      ];
      const xy = (name: string, [x, y]: [number, number]) =>
        list(atom(name), atom(formatNumber(x)), atom(formatNumber(y)));
      return list(atom('arc'), xy('start', start), xy('mid', mid), xy('end', end), stroke, fill);
    }
    case 'text':
      return list(
        atom('text'),
        str(graphic.text),
        list(atom('at'), atom(formatNumber(graphic.x)), atom(formatNumber(graphic.y)), atom(0)),
        list(
          atom('effects'),
          list(
            atom('font'),
            list(atom('size'), atom(formatNumber(graphic.size)), atom(formatNumber(graphic.size))),
          ),
        ),
      );
  }
}

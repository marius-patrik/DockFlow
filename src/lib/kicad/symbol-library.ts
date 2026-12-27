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
}

export type SymbolGraphic =
  | { type: 'rectangle'; x1: number; y1: number; x2: number; y2: number }
  | { type: 'line'; points: Array<[number, number]> }
  | { type: 'circle'; x: number; y: number; radius: number }
  | { type: 'arc'; x: number; y: number; radius: number; startAngle: number; endAngle: number }
  | { type: 'text'; x: number; y: number; text: string; size: number };

export interface SymbolDef {
  /** Library-qualified id, e.g. `Device:R`. */
  libId: string;
  name: string;
  referencePrefix: string;
  description: string;
  keywords: string;
  footprint: string;
  pins: SymbolPin[];
  graphics: SymbolGraphic[];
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
  const walk = (scope: SList) => {
    for (const child of scope.items) {
      if (child.kind !== 'list') continue;
      const head = child.items[0]?.kind === 'atom' ? child.items[0].value : null;
      if (head === 'pin') {
        const at = childList(child, 'at');
        const nameNode = childList(child, 'name');
        const numberNode = childList(child, 'number');
        pins.push({
          number: numberNode ? (scalarAt(numberNode, 1) ?? '') : '',
          name: nameNode ? (scalarAt(nameNode, 1) ?? '~') : '~',
          x: Number(at ? scalarAt(at, 1) : 0) || 0,
          y: Number(at ? scalarAt(at, 2) : 0) || 0,
          angle: Number(at ? scalarAt(at, 3) : 0) || 0,
          length: Number(scalarAt(childList(child, 'length') ?? child, 1)) || 2.54,
          electricalType: (scalarAt(child, 1) as PinElectricalType) || 'passive',
        });
      } else if (head === 'rectangle') {
        const start = childList(child, 'start');
        const end = childList(child, 'end');
        graphics.push({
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
        if (points.length > 1) graphics.push({ type: 'line', points });
      } else if (head === 'circle') {
        const center = childList(child, 'center');
        graphics.push({
          type: 'circle',
          x: Number(center && scalarAt(center, 1)) || 0,
          y: Number(center && scalarAt(center, 2)) || 0,
          radius: Number(scalarAt(childList(child, 'radius') ?? child, 1)) || 1,
        });
      } else if (head === 'symbol') {
        walk(child); // unit sub-symbols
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
  const unit = list(
    atom('symbol'),
    str(`${def.name}_1_1`),
    ...def.graphics.map((graphic) => graphicToSexpr(graphic)),
    ...def.pins.map((p) =>
      list(
        atom('pin'),
        atom(p.electricalType),
        atom('line'),
        list(atom('at'), atom(formatNumber(p.x)), atom(formatNumber(p.y)), atom(p.angle)),
        list(atom('length'), atom(formatNumber(p.length))),
        list(
          atom('name'),
          str(p.name),
          list(atom('effects'), list(atom('font'), list(atom('size'), atom('1.27'), atom('1.27')))),
        ),
        list(
          atom('number'),
          str(p.number),
          list(atom('effects'), list(atom('font'), list(atom('size'), atom('1.27'), atom('1.27')))),
        ),
      ),
    ),
  );
  return list(
    atom('symbol'),
    str(def.libId),
    property('Reference', def.referencePrefix, 5.08),
    property('Value', def.name, -5.08),
    property('Footprint', def.footprint, -7.62),
    property('Datasheet', '~', -10.16),
    property('Description', def.description, -12.7),
    unit,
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

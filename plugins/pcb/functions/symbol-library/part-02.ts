/** Part 2 of 3 — split from ../symbol-library.ts; entry re-exports all parts. */
import {
  atom,
  childList,
  childLists,
  formatNumber,
  list,
  type SList,
  scalarAt,
  str,
} from '../sexpr';
import type { PinElectricalType, SymbolDef, SymbolGraphic, SymbolPin } from './part-01';
import { pin, quadNand, symbolUnitCount } from './part-01';
import { graphicToSexpr } from './part-03';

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

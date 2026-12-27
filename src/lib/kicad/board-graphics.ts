/**
 * Board graphics engine (slice 25, §5 Board graphics and outline): graphic
 * creation/normalisation for every kind on any layer, Edge.Cuts outline
 * analysis and sources (DXF, footprint courtyard, graphic conversion),
 * dimension value/geometry (aligned/orthogonal/leader/radial/angular),
 * Code 39 + EAN-13 barcode encoding (QR matrix comes from the server),
 * stackup/drill tables, origin markers and plot expansion. Pure functions;
 * the same engine backs the panel and `kicad.graphics.*` MCP tools.
 */
import type { Board, BoardGraphic, BoardGraphicKind, DimensionPayload } from './board';
import { newUuid } from './schematic';

type Point = [number, number];
const KINDS: BoardGraphicKind[] = [
  'line',
  'rect',
  'circle',
  'arc',
  'text',
  'textbox',
  'polygon',
  'dimension',
  'barcode',
  'image',
  'table',
];
const clamp = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
const point = (value: unknown): Point =>
  Array.isArray(value) && value.length >= 2
    ? [clamp(Number(value[0]) || 0, -10000, 10000), clamp(Number(value[1]) || 0, -10000, 10000)]
    : [0, 0];

/** Junk-tolerant graphic normalisation; defaults reproduce a silk line. */
export function normalizeGraphic(input: unknown): BoardGraphic {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const kind = KINDS.includes(raw.kind as BoardGraphicKind)
    ? (raw.kind as BoardGraphicKind)
    : 'line';
  const graphic: BoardGraphic = {
    uuid: typeof raw.uuid === 'string' && raw.uuid ? raw.uuid.slice(0, 64) : newUuid(),
    kind,
    layer: typeof raw.layer === 'string' && raw.layer ? raw.layer.slice(0, 20) : 'F.SilkS',
    start: point(raw.start),
    end: point(raw.end),
    width: clamp(Number(raw.width) || 0.1, 0, 10),
  };
  if (Array.isArray(raw.polygon)) graphic.polygon = raw.polygon.slice(0, 10000).map(point);
  if (raw.filled === true) graphic.filled = true;
  if (typeof raw.netId === 'number') graphic.netId = raw.netId;
  if (typeof raw.text === 'string') graphic.text = raw.text.slice(0, 500);
  if (raw.mid) graphic.mid = point(raw.mid);
  if (typeof raw.angle === 'number') graphic.angle = clamp(raw.angle, -360, 360);
  if (['solid', 'dash', 'dot', 'dash_dot', 'dash_dot_dot'].includes(String(raw.strokeType)))
    graphic.strokeType = raw.strokeType as BoardGraphic['strokeType'];
  if (typeof raw.fontSize === 'number') graphic.fontSize = clamp(raw.fontSize, 0.1, 100);
  if (typeof raw.thickness === 'number') graphic.thickness = clamp(raw.thickness, 0, 10);
  if (raw.bold === true) graphic.bold = true;
  if (raw.italic === true) graphic.italic = true;
  if (['left', 'center', 'right'].includes(String(raw.justify)))
    graphic.justify = raw.justify as BoardGraphic['justify'];
  if (raw.mirrored === true) graphic.mirrored = true;
  if (kind === 'dimension') graphic.dimension = normalizeDimension(raw.dimension);
  if (kind === 'barcode') {
    const barcode = (raw.barcode ?? {}) as Record<string, unknown>;
    const format = ['qr', 'code39', 'ean13'].includes(String(barcode.format))
      ? (barcode.format as 'qr' | 'code39' | 'ean13')
      : 'code39';
    const content = String(barcode.content ?? '').slice(0, 500);
    graphic.barcode = {
      format,
      content,
      showText: barcode.showText !== false,
      modules: Array.isArray(barcode.modules)
        ? barcode.modules.slice(0, 500).map((row) => String(row).slice(0, 500))
        : barcodeModules(format, content),
    };
  }
  if (kind === 'image') {
    const image = (raw.image ?? {}) as Record<string, unknown>;
    graphic.image = {
      dataUrl: String(image.dataUrl ?? '').slice(0, 2_000_000),
      opacity: clamp(Number(image.opacity) || 0.6, 0.05, 1),
    };
  }
  if (kind === 'table') {
    const table = (raw.table ?? {}) as Record<string, unknown>;
    const rows = Array.isArray(table.rows)
      ? table.rows
          .slice(0, 200)
          .map((row) =>
            Array.isArray(row) ? row.slice(0, 50).map((cell) => String(cell).slice(0, 200)) : [],
          )
      : [['']];
    graphic.table = {
      rows,
      columnWidths: Array.isArray(table.columnWidths)
        ? table.columnWidths.slice(0, 50).map((w) => clamp(Number(w) || 20, 1, 500))
        : (rows[0] ?? ['']).map(() => 20),
      rowHeight: clamp(Number(table.rowHeight) || 5, 1, 100),
    };
  }
  return graphic;
}

export function normalizeDimension(input: unknown): DimensionPayload {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  return {
    kind: ['aligned', 'orthogonal', 'leader', 'radial', 'angular'].includes(String(raw.kind))
      ? (raw.kind as DimensionPayload['kind'])
      : 'aligned',
    height: clamp(Number(raw.height) || 5, -1000, 1000),
    units: ['mm', 'mil', 'inch'].includes(String(raw.units))
      ? (raw.units as DimensionPayload['units'])
      : 'mm',
    precision: Math.round(clamp(Number(raw.precision ?? 2), 0, 6)),
    ...(typeof raw.prefix === 'string' && raw.prefix ? { prefix: raw.prefix.slice(0, 50) } : {}),
    ...(typeof raw.suffix === 'string' && raw.suffix ? { suffix: raw.suffix.slice(0, 50) } : {}),
    textPosition: ['middle', 'start', 'end'].includes(String(raw.textPosition))
      ? (raw.textPosition as DimensionPayload['textPosition'])
      : 'middle',
    arrowLength: clamp(Number(raw.arrowLength) || 1.5, 0.1, 20),
    ...(raw.axis === 'y' ? { axis: 'y' as const } : {}),
    ...(raw.third ? { third: point(raw.third) } : {}),
  };
}

export const createGraphic = (input: unknown): BoardGraphic => normalizeGraphic(input);

/** Circle through three points; null when collinear. */
export function arcCircle(start: Point, mid: Point, end: Point) {
  const d =
    2 *
    (start[0] * (mid[1] - end[1]) + mid[0] * (end[1] - start[1]) + end[0] * (start[1] - mid[1]));
  if (Math.abs(d) < 1e-9) return null;
  const sq = (p: Point) => p[0] * p[0] + p[1] * p[1];
  const centre: Point = [
    (sq(start) * (mid[1] - end[1]) +
      sq(mid) * (end[1] - start[1]) +
      sq(end) * (start[1] - mid[1])) /
      d,
    (sq(start) * (end[0] - mid[0]) +
      sq(mid) * (start[0] - end[0]) +
      sq(end) * (mid[0] - start[0])) /
      d,
  ];
  return { centre, radius: Math.hypot(start[0] - centre[0], start[1] - centre[1]) };
}

/** Sampled arc polyline from start through mid to end. */
export function arcPoints(graphic: BoardGraphic, steps = 32): Point[] {
  const mid = graphic.mid ?? graphic.end;
  const circle = arcCircle(graphic.start, mid, graphic.end);
  if (!circle) return [graphic.start, mid, graphic.end];
  const angleOf = (p: Point) => Math.atan2(p[1] - circle.centre[1], p[0] - circle.centre[0]);
  // Choose the sweep direction (cw/ccw) that passes through mid.
  const norm = (a: number) => ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const ccw = norm(angleOf(graphic.end) - angleOf(graphic.start));
  const midCcw = norm(angleOf(mid) - angleOf(graphic.start));
  const sweep = midCcw <= ccw ? ccw : ccw - Math.PI * 2;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = angleOf(graphic.start) + (sweep * i) / steps;
    return [
      circle.centre[0] + circle.radius * Math.cos(angle),
      circle.centre[1] + circle.radius * Math.sin(angle),
    ] as Point;
  });
}

const graphicEndpoints = (graphic: BoardGraphic): Point[] => {
  switch (graphic.kind) {
    case 'line':
    case 'arc':
      return [graphic.start, graphic.end];
    case 'rect':
      return [
        graphic.start,
        [graphic.end[0], graphic.start[1]],
        graphic.end,
        [graphic.start[0], graphic.end[1]],
        graphic.start,
      ];
    case 'polygon':
      return graphic.polygon?.length ? [...graphic.polygon, graphic.polygon[0] as Point] : [];
    default:
      return [];
  }
};

const graphicLength = (graphic: BoardGraphic): number => {
  if (graphic.kind === 'circle')
    return (
      2 * Math.PI * Math.hypot(graphic.end[0] - graphic.start[0], graphic.end[1] - graphic.start[1])
    );
  const points = graphic.kind === 'arc' ? arcPoints(graphic, 64) : graphicEndpoints(graphic);
  return points.reduce(
    (sum, p, i) =>
      i === 0
        ? sum
        : sum + Math.hypot(p[0] - (points[i - 1] as Point)[0], p[1] - (points[i - 1] as Point)[1]),
    0,
  );
};

export interface OutlineReport {
  closed: boolean;
  loops: number;
  areaMm2: number;
  perimeterMm: number;
  openEnds: Point[];
  items: number;
  message: string;
}

/** Analyse the Edge.Cuts outline: closed loops, area, perimeter, open ends. */
export function analyseOutline(board: Board): OutlineReport {
  const outline = board.graphics.filter(
    (g) => g.layer === 'Edge.Cuts' && ['line', 'arc', 'circle', 'rect', 'polygon'].includes(g.kind),
  );
  const key = (p: Point) => `${Math.round(p[0] * 1000)},${Math.round(p[1] * 1000)}`;
  const degree = new Map<string, { point: Point; count: number }>();
  let loops = 0;
  let area = 0;
  for (const graphic of outline) {
    if (graphic.kind === 'circle') {
      const r = Math.hypot(graphic.end[0] - graphic.start[0], graphic.end[1] - graphic.start[1]);
      loops += 1;
      area += Math.PI * r * r;
      continue;
    }
    const points = graphicEndpoints(graphic);
    if (graphic.kind === 'rect' || graphic.kind === 'polygon') {
      loops += 1;
      area += Math.abs(
        points.reduce((sum, p, i) => {
          const next = points[(i + 1) % points.length] as Point;
          return sum + p[0] * next[1] - next[0] * p[1];
        }, 0) / 2,
      );
      continue;
    }
    for (const endpoint of [graphic.start, graphic.end]) {
      const entry = degree.get(key(endpoint)) ?? { point: endpoint, count: 0 };
      entry.count += 1;
      degree.set(key(endpoint), entry);
    }
  }
  const openEnds = [...degree.values()].filter((e) => e.count % 2 === 1).map((e) => e.point);
  const chainItems = outline.filter((g) => g.kind === 'line' || g.kind === 'arc');
  if (chainItems.length > 0 && openEnds.length === 0) {
    loops += 1;
    // Order the chain for area when it is a single loop.
    const ordered: Point[] = [chainItems[0]?.start as Point];
    const used = new Set<number>();
    let current = chainItems[0]?.start as Point;
    for (let guard = 0; guard < chainItems.length; guard += 1) {
      const index = chainItems.findIndex(
        (g, i) => !used.has(i) && (key(g.start) === key(current) || key(g.end) === key(current)),
      );
      if (index < 0) break;
      used.add(index);
      const graphic = chainItems[index] as BoardGraphic;
      const forward = key(graphic.start) === key(current);
      const points = graphic.kind === 'arc' ? arcPoints(graphic, 32) : [graphic.start, graphic.end];
      const oriented = forward ? points : [...points].reverse();
      ordered.push(...oriented.slice(1));
      current = oriented[oriented.length - 1] as Point;
    }
    if (used.size === chainItems.length)
      area += Math.abs(
        ordered.reduce((sum, p, i) => {
          const next = ordered[(i + 1) % ordered.length] as Point;
          return sum + p[0] * next[1] - next[0] * p[1];
        }, 0) / 2,
      );
  }
  const perimeter = outline.reduce((sum, g) => sum + graphicLength(g), 0);
  const closed = outline.length > 0 && openEnds.length === 0;
  return {
    closed,
    loops,
    areaMm2: Math.round(area * 1000) / 1000,
    perimeterMm: Math.round(perimeter * 1000) / 1000,
    openEnds,
    items: outline.length,
    message:
      outline.length === 0
        ? 'No Edge.Cuts outline'
        : closed
          ? `Closed outline: ${loops} loop(s), ${area.toFixed(1)} mm², perimeter ${perimeter.toFixed(1)} mm`
          : `Outline open at ${openEnds.length} end(s)`,
  };
}

/** Replace/append the outline from DXF text (Edge.Cuts entities). */
export function outlineFromGraphics(board: Board, imported: BoardGraphic[], replace = true): Board {
  const edge = imported.filter((g) => g.layer === 'Edge.Cuts');
  const source = edge.length > 0 ? edge : imported;
  if (source.length === 0) throw new Error('No outline geometry in the imported graphics');
  const outline = source.map((g) => ({ ...g, uuid: newUuid(), layer: 'Edge.Cuts' }));
  return {
    ...board,
    graphics: [
      ...(replace ? board.graphics.filter((g) => g.layer !== 'Edge.Cuts') : board.graphics),
      ...outline,
    ],
  };
}

/** Outline from a footprint courtyard (rotated rectangle polygon). */
export function outlineFromFootprint(board: Board, footprintUuid: string): Board {
  const fp = board.footprints.find((candidate) => candidate.uuid === footprintUuid);
  if (!fp) throw new Error('Footprint not found');
  const angle = (fp.angle * Math.PI) / 180;
  const corners: Point[] = [
    [-fp.courtyardWidth / 2, -fp.courtyardHeight / 2],
    [fp.courtyardWidth / 2, -fp.courtyardHeight / 2],
    [fp.courtyardWidth / 2, fp.courtyardHeight / 2],
    [-fp.courtyardWidth / 2, fp.courtyardHeight / 2],
  ].map(([x, y]) => [
    fp.x + (x as number) * Math.cos(angle) - (y as number) * Math.sin(angle),
    fp.y + (x as number) * Math.sin(angle) + (y as number) * Math.cos(angle),
  ]);
  return {
    ...board,
    graphics: [
      ...board.graphics.filter((g) => g.layer !== 'Edge.Cuts'),
      normalizeGraphic({
        kind: 'polygon',
        layer: 'Edge.Cuts',
        polygon: corners,
        start: corners[0],
        end: corners[1],
        width: 0.1,
      }),
    ],
  };
}

/** Convert an existing graphic into the Edge.Cuts outline. */
export function convertGraphicToOutline(board: Board, graphicUuid: string): Board {
  const graphic = board.graphics.find((candidate) => candidate.uuid === graphicUuid);
  if (!graphic) throw new Error('Graphic not found');
  if (!['line', 'arc', 'circle', 'rect', 'polygon'].includes(graphic.kind))
    throw new Error(`A ${graphic.kind} cannot become the board outline`);
  return {
    ...board,
    graphics: board.graphics.map((candidate) =>
      candidate.uuid === graphicUuid ? { ...candidate, layer: 'Edge.Cuts' } : candidate,
    ),
  };
}

const UNIT_FACTOR = { mm: 1, mil: 1000 / 25.4, inch: 1 / 25.4 } as const;

export interface DimensionGeometry {
  value: number;
  text: string;
  lines: Array<[Point, Point]>;
  arrows: Array<{ tip: Point; angle: number }>;
  textAt: Point;
  textAngle: number;
}

/** Dimension value + drawing geometry for every dimension kind. */
export function dimensionGeometry(graphic: BoardGraphic): DimensionGeometry {
  const d = normalizeDimension(graphic.dimension);
  const { start, end } = graphic;
  const format = (mm: number) =>
    `${d.prefix ?? ''}${(mm * UNIT_FACTOR[d.units]).toFixed(d.precision)}${d.suffix ?? ''}`;
  if (d.kind === 'leader') {
    const shoulder: Point = [end[0] + 5, end[1]];
    return {
      value: Math.hypot(end[0] - start[0], end[1] - start[1]),
      text: graphic.text ?? '',
      lines: [
        [start, end],
        [end, shoulder],
      ],
      arrows: [{ tip: start, angle: Math.atan2(start[1] - end[1], start[0] - end[0]) }],
      textAt: [shoulder[0] + 1, shoulder[1]],
      textAngle: 0,
    };
  }
  if (d.kind === 'radial') {
    const radius = Math.hypot(end[0] - start[0], end[1] - start[1]);
    const angle = Math.atan2(end[1] - start[1], end[0] - start[0]);
    const outside: Point = [
      end[0] + Math.cos(angle) * d.height,
      end[1] + Math.sin(angle) * d.height,
    ];
    return {
      value: radius,
      text: `R${format(radius)}`,
      lines: [[start, outside]],
      arrows: [{ tip: end, angle }],
      textAt: outside,
      textAngle: 0,
    };
  }
  if (d.kind === 'angular') {
    const third = d.third ?? end;
    const a1 = Math.atan2(end[1] - start[1], end[0] - start[0]);
    const a2 = Math.atan2(third[1] - start[1], third[0] - start[0]);
    let sweep = a2 - a1;
    while (sweep <= -Math.PI) sweep += Math.PI * 2;
    while (sweep > Math.PI) sweep -= Math.PI * 2;
    const radius = Math.abs(d.height) || 10;
    const arc: Array<[Point, Point]> = [];
    for (let i = 0; i < 24; i += 1) {
      const t1 = a1 + (sweep * i) / 24;
      const t2 = a1 + (sweep * (i + 1)) / 24;
      arc.push([
        [start[0] + radius * Math.cos(t1), start[1] + radius * Math.sin(t1)],
        [start[0] + radius * Math.cos(t2), start[1] + radius * Math.sin(t2)],
      ]);
    }
    const midAngle = a1 + sweep / 2;
    return {
      value: Math.abs((sweep * 180) / Math.PI),
      text: `${d.prefix ?? ''}${Math.abs((sweep * 180) / Math.PI).toFixed(d.precision)}°${d.suffix ?? ''}`,
      lines: [[[start[0], start[1]], end], [[start[0], start[1]], third], ...arc],
      arrows: [
        {
          tip: [start[0] + radius * Math.cos(a2), start[1] + radius * Math.sin(a2)],
          angle: a2 + (sweep > 0 ? Math.PI / 2 : -Math.PI / 2),
        },
      ],
      textAt: [
        start[0] + (radius + 2) * Math.cos(midAngle),
        start[1] + (radius + 2) * Math.sin(midAngle),
      ],
      textAngle: 0,
    };
  }
  // Aligned / orthogonal share the offset dimension-line construction.
  const measured: [Point, Point] =
    d.kind === 'orthogonal'
      ? d.axis === 'y'
        ? [start, [start[0], end[1]]]
        : [start, [end[0], start[1]]]
      : [start, end];
  const [a, b] = measured;
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const dir: Point = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
  const normal: Point = [-dir[1], dir[0]];
  const a2: Point = [a[0] + normal[0] * d.height, a[1] + normal[1] * d.height];
  const b2: Point = [b[0] + normal[0] * d.height, b[1] + normal[1] * d.height];
  const textT = d.textPosition === 'start' ? 0 : d.textPosition === 'end' ? 1 : 0.5;
  return {
    value: length,
    text: format(length),
    lines: [
      [a, a2],
      [b, b2],
      [a2, b2],
    ],
    arrows: [
      { tip: a2, angle: Math.atan2(-dir[1], -dir[0]) },
      { tip: b2, angle: Math.atan2(dir[1], dir[0]) },
    ],
    textAt: [a2[0] + (b2[0] - a2[0]) * textT, a2[1] + (b2[1] - a2[1]) * textT],
    textAngle: (Math.atan2(dir[1], dir[0]) * 180) / Math.PI,
  };
}

// Code 39 element patterns (wide=1) for 0-9 A-Z - . space $ / + % *
const CODE39: Record<string, string> = {
  '0': '000110100',
  '1': '100100001',
  '2': '001100001',
  '3': '101100000',
  '4': '000110001',
  '5': '100110000',
  '6': '001110000',
  '7': '000100101',
  '8': '100100100',
  '9': '001100100',
  A: '100001001',
  B: '001001001',
  C: '101001000',
  D: '000011001',
  E: '100011000',
  F: '001011000',
  G: '000001101',
  H: '100001100',
  I: '001001100',
  J: '000011100',
  K: '100000011',
  L: '001000011',
  M: '101000010',
  N: '000010011',
  O: '100010010',
  P: '001010010',
  Q: '000000111',
  R: '100000110',
  S: '001000110',
  T: '000010110',
  U: '110000001',
  V: '011000001',
  W: '111000000',
  X: '010010001',
  Y: '110010000',
  Z: '011010000',
  '-': '010000101',
  '.': '110000100',
  ' ': '011000100',
  $: '010101000',
  '/': '010100010',
  '+': '010001010',
  '%': '000101010',
  '*': '010010100',
};

export function code39Modules(content: string): string[] {
  const text = `*${content.toUpperCase().replace(/[^0-9A-Z\-. $/+%]/g, '')}*`;
  let row = '';
  for (const char of text) {
    const pattern = CODE39[char] as string;
    pattern.split('').forEach((wide, index) => {
      row += (index % 2 === 0 ? '1' : '0').repeat(wide === '1' ? 3 : 1);
    });
    row += '0';
  }
  return [row];
}

const EAN_L = [
  '0001101',
  '0011001',
  '0010011',
  '0111101',
  '0100011',
  '0110001',
  '0101111',
  '0111011',
  '0110111',
  '0001011',
];
const EAN_G = [
  '0100111',
  '0110011',
  '0011011',
  '0100001',
  '0011101',
  '0111001',
  '0000101',
  '0010001',
  '0001001',
  '0010111',
];
const EAN_R = EAN_L.map((code) =>
  code
    .split('')
    .map((bit) => (bit === '1' ? '0' : '1'))
    .join(''),
);
const EAN_PARITY = [
  'LLLLLL',
  'LLGLGG',
  'LLGGLG',
  'LLGGGL',
  'LGLLGG',
  'LGGLLG',
  'LGGGLL',
  'LGLGLG',
  'LGLGGL',
  'LGGLGL',
];

export function ean13Modules(content: string): string[] {
  const digits = content.replace(/\D/g, '').padStart(12, '0').slice(0, 12);
  const check =
    (10 -
      (digits.split('').reduce((sum, digit, i) => sum + Number(digit) * (i % 2 === 0 ? 1 : 3), 0) %
        10)) %
    10;
  const full = digits + String(check);
  const parity = EAN_PARITY[Number(full[0])] as string;
  let row = '101';
  for (let i = 1; i <= 6; i += 1)
    row += (parity[i - 1] === 'L' ? EAN_L : EAN_G)[Number(full[i])] as string;
  row += '01010';
  for (let i = 7; i <= 12; i += 1) row += EAN_R[Number(full[i])] as string;
  return [`${row}101`];
}

/** Module matrix for a barcode; QR matrices are generated server-side. */
export function barcodeModules(format: 'qr' | 'code39' | 'ean13', content: string): string[] {
  if (format === 'code39') return code39Modules(content);
  if (format === 'ean13') return ean13Modules(content);
  return [];
}

/** Stackup table rows from layer entries (name/material/thickness). */
export function stackupTable(
  entries: Array<{ name: string; material?: string | undefined; thicknessMm?: number | undefined }>,
): string[][] {
  return [
    ['Layer', 'Material', 'Thickness (mm)'],
    ...entries.map((entry) => [
      entry.name,
      entry.material ?? '',
      entry.thicknessMm === undefined ? '' : entry.thicknessMm.toFixed(3),
    ]),
  ];
}

/** Drill table rows: hole size, count, plated, from vias + pad drills. */
export function drillTable(board: Board): string[][] {
  const counts = new Map<string, { size: number; count: number; plated: boolean }>();
  const add = (size: number, plated: boolean) => {
    const key = `${size.toFixed(3)}-${plated ? 'pth' : 'npth'}`;
    const entry = counts.get(key) ?? { size, count: 0, plated };
    entry.count += 1;
    counts.set(key, entry);
  };
  for (const via of board.vias) add(via.drill, true);
  for (const fp of board.footprints)
    for (const pad of fp.pads) if (pad.drill) add(pad.drill, pad.type === 'thru_hole');
  return [
    ['Hole (mm)', 'Count', 'Plated'],
    ...[...counts.values()]
      .sort((a, b) => a.size - b.size)
      .map((entry) => [entry.size.toFixed(3), String(entry.count), entry.plated ? 'PTH' : 'NPTH']),
  ];
}

/** Origin marker geometry (cross + circle) for board/drill origins. */
export function originMarkers(board: Board) {
  const origins = board.origins ?? { board: [0, 0] as Point, drill: [0, 0] as Point };
  const marker = (centre: Point) => ({
    centre,
    lines: [
      [
        [centre[0] - 3, centre[1]],
        [centre[0] + 3, centre[1]],
      ],
      [
        [centre[0], centre[1] - 3],
        [centre[0], centre[1] + 3],
      ],
    ] as Array<[Point, Point]>,
    radius: 2,
  });
  return { board: marker(origins.board), drill: marker(origins.drill) };
}

/**
 * Expand a graphic into plot primitives (line/rect/circle/text/polygon)
 * for Gerber/plot output and canvas rendering. Images are guides and
 * expand to nothing; dimensions/barcodes/tables/textboxes decompose.
 */
export function expandGraphicForPlot(graphic: BoardGraphic): BoardGraphic[] {
  const base = { layer: graphic.layer, width: graphic.width };
  switch (graphic.kind) {
    case 'image':
      return [];
    case 'arc': {
      const points = arcPoints(graphic, 48);
      return points
        .slice(1)
        .map((point, i) =>
          normalizeGraphic({ ...base, kind: 'line', start: points[i], end: point }),
        );
    }
    case 'textbox':
      return [
        normalizeGraphic({ ...base, kind: 'rect', start: graphic.start, end: graphic.end }),
        normalizeGraphic({
          ...base,
          kind: 'text',
          text: graphic.text ?? '',
          start: [graphic.start[0] + 1, graphic.start[1] + (graphic.fontSize ?? 1) + 1],
          end: graphic.end,
          fontSize: graphic.fontSize,
          bold: graphic.bold,
          italic: graphic.italic,
          justify: graphic.justify,
          mirrored: graphic.mirrored,
        }),
      ];
    case 'dimension': {
      const geometry = dimensionGeometry(graphic);
      const arrowLines = geometry.arrows.flatMap((arrow) =>
        [-0.45, 0.45].map((spread) =>
          normalizeGraphic({
            ...base,
            kind: 'line',
            start: arrow.tip,
            end: [
              arrow.tip[0] -
                Math.cos(arrow.angle + spread) * (graphic.dimension?.arrowLength ?? 1.5),
              arrow.tip[1] -
                Math.sin(arrow.angle + spread) * (graphic.dimension?.arrowLength ?? 1.5),
            ],
          }),
        ),
      );
      return [
        ...geometry.lines.map(([start, end]) =>
          normalizeGraphic({ ...base, kind: 'line', start, end }),
        ),
        ...arrowLines,
        normalizeGraphic({
          ...base,
          kind: 'text',
          text: geometry.text,
          start: geometry.textAt,
          end: geometry.textAt,
          angle: geometry.textAngle,
          fontSize: graphic.fontSize,
        }),
      ];
    }
    case 'barcode': {
      const rows = graphic.barcode?.modules ?? [];
      if (rows.length === 0) return [];
      const moduleW = (graphic.end[0] - graphic.start[0]) / Math.max(1, rows[0]?.length ?? 1);
      const moduleH = (graphic.end[1] - graphic.start[1]) / rows.length;
      const rects: BoardGraphic[] = [];
      rows.forEach((row, y) => {
        let runStart = -1;
        for (let x = 0; x <= row.length; x += 1) {
          if (row[x] === '1' && runStart < 0) runStart = x;
          if (row[x] !== '1' && runStart >= 0) {
            const x1 = graphic.start[0] + runStart * moduleW;
            const y1 = graphic.start[1] + y * moduleH;
            rects.push(
              normalizeGraphic({
                ...base,
                kind: 'polygon',
                filled: true,
                width: 0,
                polygon: [
                  [x1, y1],
                  [graphic.start[0] + x * moduleW, y1],
                  [graphic.start[0] + x * moduleW, y1 + moduleH],
                  [x1, y1 + moduleH],
                ],
                start: [x1, y1],
                end: [graphic.start[0] + x * moduleW, y1 + moduleH],
              }),
            );
            runStart = -1;
          }
        }
      });
      if (graphic.barcode?.showText)
        rects.push(
          normalizeGraphic({
            ...base,
            kind: 'text',
            text: graphic.barcode.content,
            start: [(graphic.start[0] + graphic.end[0]) / 2, graphic.end[1] + 2],
            end: graphic.end,
            fontSize: graphic.fontSize,
          }),
        );
      return rects;
    }
    case 'table': {
      const table = graphic.table;
      if (!table) return [];
      const totalWidth = table.columnWidths.reduce((sum, w) => sum + w, 0);
      const totalHeight = table.rowHeight * table.rows.length;
      const items: BoardGraphic[] = [
        normalizeGraphic({
          ...base,
          kind: 'rect',
          start: graphic.start,
          end: [graphic.start[0] + totalWidth, graphic.start[1] + totalHeight],
        }),
      ];
      let x = graphic.start[0];
      for (const width of table.columnWidths.slice(0, -1)) {
        x += width;
        items.push(
          normalizeGraphic({
            ...base,
            kind: 'line',
            start: [x, graphic.start[1]],
            end: [x, graphic.start[1] + totalHeight],
          }),
        );
      }
      table.rows.forEach((row, rowIndex) => {
        const y = graphic.start[1] + rowIndex * table.rowHeight;
        if (rowIndex > 0)
          items.push(
            normalizeGraphic({
              ...base,
              kind: 'line',
              start: [graphic.start[0], y],
              end: [graphic.start[0] + totalWidth, y],
            }),
          );
        let cellX = graphic.start[0];
        row.forEach((cell, columnIndex) => {
          items.push(
            normalizeGraphic({
              ...base,
              kind: 'text',
              text: cell,
              start: [cellX + 1, y + table.rowHeight - 1.5],
              end: [cellX, y],
              fontSize: graphic.fontSize,
              bold: rowIndex === 0,
            }),
          );
          cellX += table.columnWidths[columnIndex] ?? 20;
        });
      });
      return items;
    }
    default:
      return [graphic];
  }
}

export const GRAPHIC_KINDS = KINDS;
export const GRAPHIC_LAYERS = [
  'F.SilkS',
  'B.SilkS',
  'F.Fab',
  'B.Fab',
  'F.CrtYd',
  'B.CrtYd',
  'Edge.Cuts',
  'Dwgs.User',
  'Cmts.User',
  'Eco1.User',
  'Eco2.User',
  'Margin',
  'F.Cu',
  'B.Cu',
  'F.Mask',
  'B.Mask',
  'F.Paste',
  'B.Paste',
];

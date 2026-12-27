import {
  type CompoundShapeOp,
  flattenSubpath,
  type GradientPaint,
  type GuideDef,
  newId,
  nodeBounds,
  nodeSubpaths,
  type Subpath,
  type Vec,
  type VectorNode,
} from './model';
import type { PathfinderPiece, Ring } from './pathfinder';
import { simplifySubpaths } from './path-ops';

/**
 * Path operations completion (parity §6, slice 19): Pathfinder
 * options, compound-shape helpers, Simplify options, direction
 * readout, Split into Grid, path guides, trim marks and gradient
 * expansion. Pure geometry over the document model; the server router
 * wraps these (plus Clipper2 for compound shapes) as MCP tools.
 */

// --- Pathfinder options ---------------------------------------------------

export interface PathfinderOptions {
  /** Decimal places coordinates snap to (Illustrator precision). */
  precision: number;
  removeRedundantPoints: boolean;
  divideRemoveUnpainted: boolean;
  outlineRemoveUnpainted: boolean;
}

export const defaultPathfinderOptions = (): PathfinderOptions => ({
  precision: 3,
  removeRedundantPoints: true,
  divideRemoveUnpainted: true,
  outlineRemoveUnpainted: true,
});

export function normalizePathfinderOptions(input: unknown): PathfinderOptions {
  const raw = (input ?? {}) as Record<string, unknown>;
  const defaults = defaultPathfinderOptions();
  const precision = Number(raw.precision);
  return {
    precision: Number.isFinite(precision)
      ? Math.min(6, Math.max(0, Math.round(precision)))
      : defaults.precision,
    removeRedundantPoints:
      typeof raw.removeRedundantPoints === 'boolean'
        ? raw.removeRedundantPoints
        : defaults.removeRedundantPoints,
    divideRemoveUnpainted:
      typeof raw.divideRemoveUnpainted === 'boolean'
        ? raw.divideRemoveUnpainted
        : defaults.divideRemoveUnpainted,
    outlineRemoveUnpainted:
      typeof raw.outlineRemoveUnpainted === 'boolean'
        ? raw.outlineRemoveUnpainted
        : defaults.outlineRemoveUnpainted,
  };
}

const ringArea = (ring: Ring): number => {
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    area += x1 * y2 - x2 * y1;
  }
  return area / 2;
};

/**
 * Boolean robustness: drop duplicate/coincident points and zero-area
 * sliver rings; self-intersecting and hole rings keep their meaning.
 */
export function sanitizeRing(ring: Ring, epsilon = 1e-9): Ring {
  const points: Ring = [];
  for (const point of ring) {
    const last = points[points.length - 1];
    if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) > epsilon) {
      points.push(point);
    }
  }
  while (
    points.length > 1 &&
    Math.hypot(
      points[0][0] - points[points.length - 1][0],
      points[0][1] - points[points.length - 1][1],
    ) <= epsilon
  ) {
    points.pop();
  }
  return points.length >= 3 && Math.abs(ringArea(points)) > epsilon ? points : [];
}

export const sanitizeRings = (rings: Ring[], epsilon = 1e-9): Ring[] =>
  rings.map((ring) => sanitizeRing(ring, epsilon)).filter((ring) => ring.length >= 3);

function removeCollinear(ring: Ring, epsilon: number): Ring {
  if (ring.length < 4) return ring;
  const kept: Ring = [];
  for (let i = 0; i < ring.length; i++) {
    const prev = ring[(i - 1 + ring.length) % ring.length];
    const point = ring[i];
    const next = ring[(i + 1) % ring.length];
    const cross =
      (point[0] - prev[0]) * (next[1] - point[1]) - (point[1] - prev[1]) * (next[0] - point[0]);
    const scale = Math.hypot(next[0] - prev[0], next[1] - prev[1]) || 1;
    if (Math.abs(cross) / scale > epsilon) kept.push(point);
  }
  return kept.length >= 3 ? kept : ring;
}

/**
 * Apply Pathfinder options to boolean pieces. `painted[i]` says
 * whether operand i carries paint for this op (fill for Divide,
 * stroke for Outline); unpainted pieces drop when the option is on.
 */
export function applyPathfinderOptions(
  op: string,
  pieces: PathfinderPiece[],
  options: PathfinderOptions,
  painted: boolean[] = [],
): PathfinderPiece[] {
  const factor = 10 ** options.precision;
  const snap = (value: number) => Math.round(value * factor) / factor;
  const epsilon = 0.5 / factor;
  return pieces.flatMap((piece) => {
    if (
      (op === 'divide' && options.divideRemoveUnpainted && painted[piece.operand] === false) ||
      (op === 'outline' && options.outlineRemoveUnpainted && painted[piece.operand] === false)
    ) {
      return [];
    }
    const rings = sanitizeRings(
      piece.rings.map((ring) => {
        const snapped: Ring = ring.map(([x, y]) => [snap(x), snap(y)]);
        return options.removeRedundantPoints ? removeCollinear(snapped, epsilon) : snapped;
      }),
      epsilon * epsilon,
    );
    return rings.length ? [{ rings, operand: piece.operand }] : [];
  });
}

// --- Compound shape --------------------------------------------------------

export const COMPOUND_SHAPE_OPS: CompoundShapeOp[] = [
  'unite',
  'minusFront',
  'minusBack',
  'intersect',
  'exclude',
];

/** Expand a compound shape group to a plain path of its result rings. */
export function expandCompoundShape(node: VectorNode): VectorNode | null {
  if (node.kind !== 'group' || !node.compoundShape) return null;
  return {
    kind: 'path',
    id: node.id,
    name: node.name,
    subpaths: node.compoundShape.rings.map((ring) => ({
      closed: true,
      anchors: ring.map((point) => ({ point })),
    })),
    fillRule: 'evenodd',
    appearance: node.appearance,
    visible: node.visible,
    locked: node.locked,
    layerId: node.layerId,
  };
}

/** Release a compound shape back to its editable operands. */
export function releaseCompoundShape(node: VectorNode): VectorNode[] | null {
  if (node.kind !== 'group' || !node.compoundShape) return null;
  return node.children;
}

// --- Simplify ---------------------------------------------------------------

export interface SimplifyOptions {
  curvePrecision: number; // 0..100
  angleThreshold: number; // degrees; sharper corners survive
  straightLines: boolean;
  auto: boolean;
}

export const defaultSimplifyOptions = (): SimplifyOptions => ({
  curvePrecision: 50,
  angleThreshold: 0,
  straightLines: false,
  auto: false,
});

export function normalizeSimplifyOptions(input: unknown): SimplifyOptions {
  const raw = (input ?? {}) as Record<string, unknown>;
  const defaults = defaultSimplifyOptions();
  const clamp = (value: unknown, min: number, max: number, fallback: number) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };
  return {
    curvePrecision: clamp(raw.curvePrecision, 0, 100, defaults.curvePrecision),
    angleThreshold: clamp(raw.angleThreshold, 0, 180, defaults.angleThreshold),
    straightLines: raw.straightLines === true,
    auto: raw.auto === true,
  };
}

const anchorCount = (subpaths: Subpath[]) =>
  subpaths.reduce((sum, sp) => sum + sp.anchors.length, 0);

function turnAngle(a: Vec, b: Vec, c: Vec): number {
  const v1 = { x: b.x - a.x, y: b.y - a.y };
  const v2 = { x: c.x - b.x, y: c.y - b.y };
  const l1 = Math.hypot(v1.x, v1.y) || 1;
  const l2 = Math.hypot(v2.x, v2.y) || 1;
  const cos = Math.min(1, Math.max(-1, (v1.x * v2.x + v1.y * v2.y) / (l1 * l2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

/**
 * Simplify with Illustrator's options: curve precision drives the RDP
 * tolerance, the angle threshold re-inserts original anchors at sharp
 * corners, straight lines drops handles, auto searches for the
 * precision that roughly halves the anchor count.
 */
export function simplifyWithOptions(
  subpaths: Subpath[],
  options: SimplifyOptions,
): { subpaths: Subpath[]; originalPoints: number; simplifiedPoints: number; precision: number } {
  const originalPoints = anchorCount(subpaths);
  const run = (precision: number) =>
    simplifySubpaths(subpaths, precision, options.straightLines);
  let precision = options.curvePrecision;
  let result = run(precision);
  if (options.auto && originalPoints > 4) {
    let best = { precision, result, distance: Number.POSITIVE_INFINITY };
    for (let candidate = 0; candidate <= 100; candidate += 5) {
      const attempt = run(candidate);
      const distance = Math.abs(anchorCount(attempt) - originalPoints / 2);
      if (distance < best.distance) best = { precision: candidate, result: attempt, distance };
    }
    precision = best.precision;
    result = best.result;
  }
  if (options.angleThreshold > 0) {
    result = result.map((sp, index) => {
      const original = subpaths[index];
      if (!original) return sp;
      const anchors = [...sp.anchors];
      const n = original.anchors.length;
      for (let i = 0; i < n; i++) {
        const prev = original.anchors[(i - 1 + n) % n];
        const anchor = original.anchors[i];
        const next = original.anchors[(i + 1) % n];
        if (!sp.closed && (i === 0 || i === n - 1)) continue;
        if (turnAngle(prev.point, anchor.point, next.point) < options.angleThreshold) continue;
        if (anchors.some((a) => Math.hypot(a.point.x - anchor.point.x, a.point.y - anchor.point.y) < 0.01)) {
          continue;
        }
        // Insert in path order: after the nearest preceding kept anchor.
        let insertAt = anchors.length;
        let bestDistance = Number.POSITIVE_INFINITY;
        anchors.forEach((a, j) => {
          const d = Math.hypot(a.point.x - prev.point.x, a.point.y - prev.point.y);
          if (d < bestDistance) {
            bestDistance = d;
            insertAt = j + 1;
          }
        });
        anchors.splice(insertAt, 0, { ...anchor });
      }
      return { ...sp, anchors };
    });
  }
  return {
    subpaths: result,
    originalPoints,
    simplifiedPoints: anchorCount(result),
    precision,
  };
}

// --- Direction readout --------------------------------------------------------

export type PathDirection = 'clockwise' | 'counter-clockwise' | 'open' | 'mixed';

export function pathDirection(subpaths: Subpath[]): PathDirection {
  const closed = subpaths.filter((sp) => sp.closed && sp.anchors.length >= 3);
  if (closed.length === 0) return 'open';
  const signs = closed.map((sp) => {
    const ring: Ring = flattenSubpath(sp).map((p) => [p.x, p.y]);
    return Math.sign(ringArea(ring));
  });
  // Screen coordinates (y down): positive signed area reads clockwise.
  if (signs.every((s) => s > 0)) return 'clockwise';
  if (signs.every((s) => s < 0)) return 'counter-clockwise';
  return 'mixed';
}

// --- Split into grid ------------------------------------------------------------

export interface SplitGridOptions {
  rows: number;
  columns: number;
  rowGutter: number;
  columnGutter: number;
  totalWidth?: number | undefined;
  totalHeight?: number | undefined;
  addGuides: boolean;
}

export const defaultSplitGridOptions = (): SplitGridOptions => ({
  rows: 2,
  columns: 2,
  rowGutter: 0,
  columnGutter: 0,
  addGuides: false,
});

export function normalizeSplitGridOptions(input: unknown): SplitGridOptions {
  const raw = (input ?? {}) as Record<string, unknown>;
  const defaults = defaultSplitGridOptions();
  const int = (value: unknown, fallback: number) => {
    const n = Math.round(Number(value));
    return Number.isFinite(n) ? Math.min(100, Math.max(1, n)) : fallback;
  };
  const size = (value: unknown) => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? Math.min(100000, n) : undefined;
  };
  const gutter = (value: unknown) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(10000, Math.max(0, n)) : 0;
  };
  return {
    rows: int(raw.rows, defaults.rows),
    columns: int(raw.columns, defaults.columns),
    rowGutter: gutter(raw.rowGutter),
    columnGutter: gutter(raw.columnGutter),
    totalWidth: size(raw.totalWidth),
    totalHeight: size(raw.totalHeight),
    addGuides: raw.addGuides === true,
  };
}

const rectNode = (
  name: string,
  x: number,
  y: number,
  width: number,
  height: number,
  source: VectorNode,
): VectorNode => ({
  kind: 'path',
  id: newId('path'),
  name,
  subpaths: [
    {
      closed: true,
      anchors: [
        { point: { x, y } },
        { point: { x: x + width, y } },
        { point: { x: x + width, y: y + height } },
        { point: { x, y: y + height } },
      ],
    },
  ],
  appearance: source.appearance,
  visible: true,
  locked: false,
  layerId: source.layerId,
});

/** Split an object into a grid of rectangles over its bounds. */
export function splitIntoGrid(
  node: VectorNode,
  options: SplitGridOptions,
): { nodes: VectorNode[]; guides: GuideDef[] } {
  const bounds = nodeBounds(node);
  const totalWidth = options.totalWidth ?? bounds.width;
  const totalHeight = options.totalHeight ?? bounds.height;
  const cellWidth = (totalWidth - options.columnGutter * (options.columns - 1)) / options.columns;
  const cellHeight = (totalHeight - options.rowGutter * (options.rows - 1)) / options.rows;
  if (cellWidth <= 0 || cellHeight <= 0) return { nodes: [node], guides: [] };
  const nodes: VectorNode[] = [];
  const guides: GuideDef[] = [];
  for (let row = 0; row < options.rows; row++) {
    for (let column = 0; column < options.columns; column++) {
      const x = bounds.x + column * (cellWidth + options.columnGutter);
      const y = bounds.y + row * (cellHeight + options.rowGutter);
      nodes.push(rectNode(`${node.name} ${row + 1},${column + 1}`, x, y, cellWidth, cellHeight, node));
      if (options.addGuides) {
        if (row === 0 && column > 0) {
          guides.push({ id: newId('guide'), orientation: 'vertical', position: x });
        }
        if (column === 0 && row > 0) {
          guides.push({ id: newId('guide'), orientation: 'horizontal', position: y });
        }
      }
    }
  }
  return { nodes, guides };
}

// --- Path guides ------------------------------------------------------------------

/** Make Guides: selected paths become path-shaped guides. */
export function guidesFromNodes(nodes: VectorNode[]): GuideDef[] {
  return nodes.flatMap((node) =>
    nodeSubpaths(node)
      .filter((sp) => sp.anchors.length >= 2)
      .map((sp) => {
        const points = flattenSubpath(sp);
        return {
          id: newId('guide'),
          orientation: 'horizontal' as const,
          position: points[0]?.y ?? 0,
          points,
          closed: sp.closed,
        };
      }),
  );
}

/** Release Guides: path guides become path nodes again. */
export function nodesFromGuides(guides: GuideDef[], appearance: VectorNode['appearance']): VectorNode[] {
  return guides.flatMap((guide) =>
    guide.points && guide.points.length >= 2
      ? [
          {
            kind: 'path' as const,
            id: newId('path'),
            name: 'Released guide',
            subpaths: [
              { closed: guide.closed === true, anchors: guide.points.map((point) => ({ point })) },
            ],
            appearance,
            visible: true,
            locked: false,
          },
        ]
      : [],
  );
}

// --- Trim marks ---------------------------------------------------------------------

export interface TrimMarkOptions {
  offset: number;
  length: number;
}

export function normalizeTrimMarkOptions(input: unknown): TrimMarkOptions {
  const raw = (input ?? {}) as Record<string, unknown>;
  const clamp = (value: unknown, fallback: number) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(1000, Math.max(0, n)) : fallback;
  };
  return { offset: clamp(raw.offset, 12), length: clamp(raw.length, 24) };
}

/** Crop/trim mark lines around a bounds rectangle. */
export function trimMarkSubpaths(
  bounds: { x: number; y: number; width: number; height: number },
  options: TrimMarkOptions,
): Subpath[] {
  const { offset, length } = options;
  const x1 = bounds.x;
  const y1 = bounds.y;
  const x2 = bounds.x + bounds.width;
  const y2 = bounds.y + bounds.height;
  const line = (ax: number, ay: number, bx: number, by: number): Subpath => ({
    closed: false,
    anchors: [{ point: { x: ax, y: ay } }, { point: { x: bx, y: by } }],
  });
  return [
    line(x1, y1 - offset - length, x1, y1 - offset),
    line(x1 - offset - length, y1, x1 - offset, y1),
    line(x2, y1 - offset - length, x2, y1 - offset),
    line(x2 + offset, y1, x2 + offset + length, y1),
    line(x1, y2 + offset, x1, y2 + offset + length),
    line(x1 - offset - length, y2, x1 - offset, y2),
    line(x2, y2 + offset, x2, y2 + offset + length),
    line(x2 + offset, y2, x2 + offset + length, y2),
  ];
}

// --- Expand gradient ------------------------------------------------------------------

const hexToRgb = (hex: string): [number, number, number] => {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return [0, 0, 0];
  const value = Number.parseInt(match[1], 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};

const rgbToHex = ([r, g, b]: [number, number, number]): string =>
  `#${[r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;

export function gradientColorAt(gradient: GradientPaint, t: number): string {
  const stops = [...gradient.stops].sort((a, b) => a.offset - b.offset);
  if (stops.length === 0) return '#000000';
  if (t <= stops[0].offset) return stops[0].color;
  const last = stops[stops.length - 1];
  if (t >= last.offset) return last.color;
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i].offset) {
      const span = stops[i].offset - stops[i - 1].offset || 1;
      const local = (t - stops[i - 1].offset) / span;
      const a = hexToRgb(stops[i - 1].color);
      const b = hexToRgb(stops[i].color);
      return rgbToHex([
        a[0] + (b[0] - a[0]) * local,
        a[1] + (b[1] - a[1]) * local,
        a[2] + (b[2] - a[2]) * local,
      ]);
    }
  }
  return last.color;
}

/**
 * Expand a gradient fill to band objects: linear bands along the
 * gradient angle (axis-aligned bands clipped by construction to the
 * bounds for 0/90-degree gradients; other angles band along the
 * dominant axis), radial concentric rings. Each band is the object's
 * subpaths clipped to its slice by construction for rectangles and
 * bounds-sliced for other shapes via even-odd ring pairs.
 */
export function expandGradientBands(node: VectorNode, count: number): VectorNode[] | null {
  const fill = node.appearance.items.find(
    (item) => item.kind === 'fill' && item.visible && item.paint.type === 'gradient',
  );
  if (!fill || fill.paint.type !== 'gradient') return null;
  const gradient = fill.paint;
  const bands = Math.min(256, Math.max(2, Math.round(count) || 16));
  const bounds = nodeBounds(node);
  const subpaths = nodeSubpaths(node).filter((sp) => sp.closed);
  if (subpaths.length === 0 || bounds.width <= 0 || bounds.height <= 0) return null;
  const nodes: VectorNode[] = [];
  const bandAppearance = (t: number): VectorNode['appearance'] => ({
    ...node.appearance,
    items: node.appearance.items.map((item) =>
      item === fill
        ? { ...item, paint: { type: 'solid' as const, color: gradientColorAt(gradient, t) } }
        : item,
    ),
  });
  if (gradient.gradientType === 'radial') {
    for (let i = bands - 1; i >= 0; i--) {
      const t = (i + 0.5) / bands;
      const insetX = (bounds.width / 2) * (i / bands);
      const insetY = (bounds.height / 2) * (i / bands);
      const ring: Vec[] = [];
      for (let step = 0; step < 48; step++) {
        const angle = (step / 48) * Math.PI * 2;
        ring.push({
          x: bounds.x + bounds.width / 2 + Math.cos(angle) * (bounds.width / 2 - insetX),
          y: bounds.y + bounds.height / 2 + Math.sin(angle) * (bounds.height / 2 - insetY),
        });
      }
      nodes.push({
        kind: 'group',
        id: newId('group'),
        name: `${node.name} gradient ${i + 1}`,
        clip: true,
        children: [
          {
            kind: 'path',
            id: newId('path'),
            name: `ring ${i + 1}`,
            subpaths: [{ closed: true, anchors: ring.map((point) => ({ point })) }],
            appearance: bandAppearance(t),
            visible: true,
            locked: false,
            layerId: node.layerId,
          },
          {
            kind: 'path',
            id: newId('path'),
            name: 'clip',
            subpaths,
            fillRule: 'evenodd',
            appearance: node.appearance,
            visible: true,
            locked: false,
            layerId: node.layerId,
          },
        ],
        appearance: { items: [], opacity: 1 },
        visible: true,
        locked: false,
        layerId: node.layerId,
      });
    }
    return nodes;
  }
  const angle = ((gradient.angle % 360) + 360) % 360;
  const horizontal = angle < 45 || angle > 315 || (angle > 135 && angle < 225);
  const reversed = angle > 90 && angle < 270;
  for (let i = 0; i < bands; i++) {
    const t = (i + 0.5) / bands;
    const slice = reversed ? bands - 1 - i : i;
    const rect = horizontal
      ? {
          x: bounds.x + (bounds.width * slice) / bands,
          y: bounds.y,
          width: bounds.width / bands,
          height: bounds.height,
        }
      : {
          x: bounds.x,
          y: bounds.y + (bounds.height * slice) / bands,
          width: bounds.width,
          height: bounds.height / bands,
        };
    // Each band is a clipping group: the slice rectangle clipped by
    // the object's own outline, exact for arbitrary artwork.
    nodes.push({
      kind: 'group',
      id: newId('group'),
      name: `${node.name} gradient ${i + 1}`,
      clip: true,
      children: [
        {
          kind: 'path',
          id: newId('path'),
          name: `band ${i + 1}`,
          subpaths: [
            {
              closed: true,
              anchors: [
                { point: { x: rect.x, y: rect.y } },
                { point: { x: rect.x + rect.width, y: rect.y } },
                { point: { x: rect.x + rect.width, y: rect.y + rect.height } },
                { point: { x: rect.x, y: rect.y + rect.height } },
              ],
            },
          ],
          appearance: bandAppearance(t),
          visible: true,
          locked: false,
          layerId: node.layerId,
        },
        {
          kind: 'path',
          id: newId('path'),
          name: 'clip',
          subpaths,
          fillRule: 'evenodd',
          appearance: node.appearance,
          visible: true,
          locked: false,
          layerId: node.layerId,
        },
      ],
      appearance: { items: [], opacity: 1 },
      visible: true,
      locked: false,
      layerId: node.layerId,
    });
  }
  return nodes;
}

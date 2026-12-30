/**
 * Live Shapes + primitive drawing tools (parity §3/§4, slice 13).
 * Pure geometry over the shape node: per-corner radius/type, ellipse
 * pie, polygon corner radius, star points/inner radius, line
 * length/angle, arc/spiral/grid/flare generators, drag maths
 * (Alt-from-centre, Shift constrain, arrow-key adjustment, spacebar
 * move, tilde duplicates), Expand Shape and exact SVG elements.
 * Shared client/server; appearance and ids are injected by callers.
 */
import type { Anchor, Appearance, CornerType, LiveShape, Subpath, Vec, VectorNode } from './model';

export type ShapeNode = Extract<VectorNode, { kind: 'shape' }>;
export type PrimitiveKind =
  | 'rectangle'
  | 'rounded-rectangle'
  | 'ellipse'
  | 'polygon'
  | 'star'
  | 'line'
  | 'arc'
  | 'spiral'
  | 'rectangular-grid'
  | 'polar-grid'
  | 'flare';

const KAPPA = 0.5522847498;
const clamp = (n: number, lo: number, hi: number) =>
  Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Trust-boundary normalisation for live-shape parameters. */
export function normalizeLiveShape(raw: unknown): LiveShape | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const radii = Array.isArray(r.cornerRadii)
    ? (r.cornerRadii.slice(0, 4).map((n) => clamp(Number(n) || 0, 0, 100000)) as [
        number,
        number,
        number,
        number,
      ])
    : undefined;
  while (radii && radii.length < 4) radii.push(radii[radii.length - 1] ?? 0);
  const types = Array.isArray(r.cornerTypes)
    ? (r.cornerTypes
        .slice(0, 4)
        .map((t) =>
          t === 'inverted' || t === 'chamfer' ? t : 'round',
        ) as LiveShape['cornerTypes'])
    : undefined;
  while (types && types.length < 4) types.push('round');
  const live: LiveShape = {
    cornerRadii: radii,
    cornerTypes: types,
    cornerRadiusLinked: r.cornerRadiusLinked === true ? true : undefined,
    pieStart: typeof r.pieStart === 'number' ? ((r.pieStart % 360) + 360) % 360 : undefined,
    pieEnd: typeof r.pieEnd === 'number' ? ((r.pieEnd % 360) + 360) % 360 : undefined,
    starInnerRatio:
      typeof r.starInnerRatio === 'number' ? clamp(r.starInnerRatio, 0.01, 0.99) : undefined,
    rotation: typeof r.rotation === 'number' ? clamp(r.rotation, -3600, 3600) : undefined,
  };
  return Object.values(live).some((v) => v !== undefined) ? live : undefined;
}

function rotatePoints(subpaths: Subpath[], cx: number, cy: number, deg: number): Subpath[] {
  if (!deg) return subpaths;
  const c = Math.cos(rad(deg));
  const s = Math.sin(rad(deg));
  const map = (p: Vec): Vec => ({
    x: cx + (p.x - cx) * c - (p.y - cy) * s,
    y: cy + (p.x - cx) * s + (p.y - cy) * c,
  });
  return subpaths.map((sp) => ({
    closed: sp.closed,
    anchors: sp.anchors.map((a) => ({
      ...a,
      point: map(a.point),
      inHandle: a.inHandle ? map(a.inHandle) : undefined,
      outHandle: a.outHandle ? map(a.outHandle) : undefined,
    })),
  }));
}

function roundedRectSubpaths(node: ShapeNode): Subpath[] {
  const { x, y, width: w, height: h } = node;
  const maxR = Math.min(w, h) / 2;
  const radii = (node.live?.cornerRadii ?? [0, 0, 0, 0]).map((r) => clamp(r, 0, maxR));
  const types = node.live?.cornerTypes ?? ['round', 'round', 'round', 'round'];
  // Corners clockwise from top-left; each contributes entry/exit anchors.
  const corners = [
    { cx: x, cy: y, dx: 1, dy: 1 },
    { cx: x + w, cy: y, dx: -1, dy: 1 },
    { cx: x + w, cy: y + h, dx: -1, dy: -1 },
    { cx: x, cy: y + h, dx: 1, dy: -1 },
  ];
  const anchors: Anchor[] = [];
  corners.forEach((corner, i) => {
    const r = radii[i] ?? 0;
    const type = types[i];
    const entry = { x: corner.cx, y: corner.cy + corner.dy * r };
    const exit = { x: corner.cx + corner.dx * r, y: corner.cy };
    // Walk clockwise: top-left entry is on the left edge, exit on top…
    const ordered: [Vec, Vec] = i % 2 === 0 ? [entry, exit] : [exit, entry];
    if (r === 0 || type === 'chamfer') {
      if (r === 0) anchors.push({ point: { x: corner.cx, y: corner.cy } });
      else anchors.push({ point: ordered[0] }, { point: ordered[1] });
      return;
    }
    const k = r * KAPPA * (type === 'inverted' ? -1 : 1);
    const [a, b] = ordered;
    const toCorner = { x: Math.sign(corner.cx - a.x), y: Math.sign(corner.cy - a.y) };
    const fromCorner = { x: Math.sign(b.x - corner.cx), y: Math.sign(b.y - corner.cy) };
    anchors.push(
      { point: a, smooth: true, outHandle: { x: a.x + toCorner.x * k, y: a.y + toCorner.y * k } },
      {
        point: b,
        smooth: true,
        inHandle: { x: b.x - fromCorner.x * k, y: b.y - fromCorner.y * k },
      },
    );
  });
  return [{ closed: true, anchors }];
}

function ellipseSubpaths(node: ShapeNode): Subpath[] {
  const rx = node.width / 2;
  const ry = node.height / 2;
  const cx = node.x + rx;
  const cy = node.y + ry;
  const start = node.live?.pieStart;
  const end = node.live?.pieEnd;
  const pointAt = (deg: number): Vec => ({
    x: cx + rx * Math.cos(rad(deg)),
    y: cy + ry * Math.sin(rad(deg)),
  });
  if (start === undefined || end === undefined) {
    const anchor = (px: number, py: number, hx: number, hy: number): Anchor => ({
      point: { x: px, y: py },
      smooth: true,
      inHandle: { x: px - hx, y: py - hy },
      outHandle: { x: px + hx, y: py + hy },
    });
    return [
      {
        closed: true,
        anchors: [
          anchor(cx + rx, cy, 0, ry * KAPPA),
          anchor(cx, cy + ry, -rx * KAPPA, 0),
          anchor(cx - rx, cy, 0, -ry * KAPPA),
          anchor(cx, cy - ry, rx * KAPPA, 0),
        ],
      },
    ];
  }
  // Pie wedge: centre + arc split into ≤90° Bézier segments.
  let sweep = end - start;
  while (sweep <= 0) sweep += 360;
  const segments = Math.max(1, Math.ceil(sweep / 90));
  const anchors: Anchor[] = [{ point: { x: cx, y: cy } }];
  for (let i = 0; i <= segments; i++) {
    const a0 = start + (sweep * i) / segments;
    const p = pointAt(a0);
    const segSweep = rad(sweep / segments);
    const k = (4 / 3) * Math.tan(segSweep / 4);
    const tangent = (deg: number): Vec => ({
      x: -rx * Math.sin(rad(deg)),
      y: ry * Math.cos(rad(deg)),
    });
    const t = tangent(a0);
    anchors.push({
      point: p,
      smooth: true,
      inHandle: i === 0 ? undefined : { x: p.x - t.x * k, y: p.y - t.y * k },
      outHandle: i === segments ? undefined : { x: p.x + t.x * k, y: p.y + t.y * k },
    });
  }
  return [{ closed: true, anchors }];
}

function polygonSubpaths(node: ShapeNode): Subpath[] {
  const sides = Math.max(3, Math.min(1000, Math.round(node.sides ?? 6)));
  const cx = node.x + node.width / 2;
  const cy = node.y + node.height / 2;
  const inner = node.live?.starInnerRatio;
  const vertices: Vec[] = [];
  const count = inner ? sides * 2 : sides;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 - Math.PI / 2;
    const scale = inner && i % 2 === 1 ? inner : 1;
    vertices.push({
      x: cx + (node.width / 2) * scale * Math.cos(a),
      y: cy + (node.height / 2) * scale * Math.sin(a),
    });
  }
  const radius = clamp(node.live?.cornerRadii?.[0] ?? 0, 0, Math.min(node.width, node.height) / 2);
  if (!radius) return [{ closed: true, anchors: vertices.map((point) => ({ point })) }];
  // Round each vertex: trim along both edges, Bézier through the vertex.
  const anchors: Anchor[] = [];
  vertices.forEach((v, i) => {
    const prev = vertices[(i - 1 + count) % count] ?? v;
    const next = vertices[(i + 1) % count] ?? v;
    const trim = (toward: Vec): Vec => {
      const dx = toward.x - v.x;
      const dy = toward.y - v.y;
      const len = Math.hypot(dx, dy) || 1;
      const d = Math.min(radius, len / 2);
      return { x: v.x + (dx / len) * d, y: v.y + (dy / len) * d };
    };
    const a = trim(prev);
    const b = trim(next);
    anchors.push(
      {
        point: a,
        smooth: true,
        outHandle: { x: a.x + (v.x - a.x) * 0.55, y: a.y + (v.y - a.y) * 0.55 },
      },
      {
        point: b,
        smooth: true,
        inHandle: { x: b.x + (v.x - b.x) * 0.55, y: b.y + (v.y - b.y) * 0.55 },
      },
    );
  });
  return [{ closed: true, anchors }];
}

/** Geometry for every live shape kind (model.shapeToSubpaths delegates). */
export function liveShapeSubpaths(node: ShapeNode): Subpath[] {
  const { x, y, width: w, height: h } = node;
  let subpaths: Subpath[];
  if (node.shape === 'line') {
    subpaths = [
      { closed: false, anchors: [{ point: { x, y } }, { point: { x: x + w, y: y + h } }] },
    ];
  } else if (node.shape === 'rect') subpaths = roundedRectSubpaths(node);
  else if (node.shape === 'polygon') subpaths = polygonSubpaths(node);
  else subpaths = ellipseSubpaths(node);
  return rotatePoints(subpaths, x + w / 2, y + h / 2, node.live?.rotation ?? 0);
}

/** Drag bounds: Alt draws from centre, Shift constrains square/circle. */
export function dragShapeBounds(
  start: Vec,
  end: Vec,
  options: { fromCentre?: boolean | undefined; constrain?: boolean | undefined } = {},
): { x: number; y: number; width: number; height: number } {
  let dx = end.x - start.x;
  let dy = end.y - start.y;
  if (options.constrain) {
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    dx = Math.sign(dx || 1) * side;
    dy = Math.sign(dy || 1) * side;
  }
  if (options.fromCentre) {
    return {
      x: start.x - Math.abs(dx),
      y: start.y - Math.abs(dy),
      width: Math.abs(dx) * 2,
      height: Math.abs(dy) * 2,
    };
  }
  return {
    x: Math.min(start.x, start.x + dx),
    y: Math.min(start.y, start.y + dy),
    width: Math.abs(dx),
    height: Math.abs(dy),
  };
}

/** Shift-constrain a line/arc endpoint to 45° increments (constrain angle). */
export function constrainAngle(start: Vec, end: Vec, baseAngle = 0): Vec {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  const step = Math.PI / 4;
  const angle = Math.round((Math.atan2(dy, dx) - rad(baseAngle)) / step) * step + rad(baseAngle);
  return { x: start.x + length * Math.cos(angle), y: start.y + length * Math.sin(angle) };
}

export interface ShapeSpec {
  kind: PrimitiveKind;
  x?: number | undefined;
  y?: number | undefined;
  width?: number | undefined;
  height?: number | undefined;
  sides?: number | undefined;
  cornerRadius?: number | undefined;
  cornerRadii?: [number, number, number, number] | undefined;
  cornerTypes?: LiveShape['cornerTypes'] | undefined;
  pieStart?: number | undefined;
  pieEnd?: number | undefined;
  starInnerRatio?: number | undefined;
  /** Star Ctrl-drag: outer bounds frozen while inner radius is set. */
  frozenBounds?: { x: number; y: number; width: number; height: number } | undefined;
  rotation?: number | undefined;
  /** Line/arc dialog values. */
  length?: number | undefined;
  angle?: number | undefined;
  filled?: boolean | undefined;
  /** Spiral dialog values. */
  decay?: number | undefined;
  segments?: number | undefined;
  style?: 'clockwise' | 'counterclockwise' | undefined;
  /** Grid dialog values. */
  rows?: number | undefined;
  columns?: number | undefined;
  skew?: number | undefined;
  useOutsideAsFrame?: boolean | undefined;
  concentricDividers?: number | undefined;
  radialDividers?: number | undefined;
  /** Flare dialog values. */
  haloRadius?: number | undefined;
  rings?: number | undefined;
  rays?: number | undefined;
}

const KIND_SHAPE: Partial<Record<PrimitiveKind, ShapeNode['shape']>> = {
  rectangle: 'rect',
  'rounded-rectangle': 'rect',
  ellipse: 'ellipse',
  polygon: 'polygon',
  star: 'polygon',
  line: 'line',
};

/** Build a live shape node from dialog/drag values with current appearance. */
export function createShapeNode(
  spec: ShapeSpec,
  appearance: Appearance,
  makeId: () => string,
): VectorNode {
  const x = spec.x ?? 0;
  const y = spec.y ?? 0;
  const shape = KIND_SHAPE[spec.kind];
  if (shape) {
    let width = clamp(spec.width ?? 100, 0.01, 100000);
    let height = clamp(spec.height ?? 100, 0.01, 100000);
    if (spec.kind === 'line' && spec.length !== undefined) {
      width = spec.length * Math.cos(rad(spec.angle ?? 0));
      height = spec.length * Math.sin(rad(spec.angle ?? 0));
    }
    const live = normalizeLiveShape({
      cornerRadii:
        spec.cornerRadii ??
        (spec.cornerRadius !== undefined || spec.kind === 'rounded-rectangle'
          ? [
              spec.cornerRadius ?? 10,
              spec.cornerRadius ?? 10,
              spec.cornerRadius ?? 10,
              spec.cornerRadius ?? 10,
            ]
          : undefined),
      cornerTypes: spec.cornerTypes,
      cornerRadiusLinked: spec.cornerRadius !== undefined ? true : undefined,
      pieStart: spec.pieStart,
      pieEnd: spec.pieEnd,
      starInnerRatio: spec.kind === 'star' ? (spec.starInnerRatio ?? 0.5) : spec.starInnerRatio,
      rotation: spec.rotation,
    });
    return {
      kind: 'shape',
      id: makeId(),
      name: spec.kind,
      shape,
      x,
      y,
      width,
      height,
      sides:
        shape === 'polygon'
          ? clamp(Math.round(spec.sides ?? (spec.kind === 'star' ? 5 : 6)), 3, 1000)
          : undefined,
      live,
      appearance,
      visible: true,
      locked: false,
    };
  }
  return createGeneratedNode(spec, appearance, makeId);
}

function pathNode(
  name: string,
  subpaths: Subpath[],
  appearance: Appearance,
  makeId: () => string,
): VectorNode {
  return { kind: 'path', id: makeId(), name, subpaths, appearance, visible: true, locked: false };
}

/** Arc, spiral, grids and flare generate grouped/path artwork. */
export function createGeneratedNode(
  spec: ShapeSpec,
  appearance: Appearance,
  makeId: () => string,
): VectorNode {
  const x = spec.x ?? 0;
  const y = spec.y ?? 0;
  const w = clamp(spec.width ?? 100, 1, 100000);
  const h = clamp(spec.height ?? 100, 1, 100000);
  if (spec.kind === 'arc') {
    const sweep = clamp(spec.angle ?? 90, -360, 360);
    const start = spec.rotation ?? -90;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const steps = Math.max(2, Math.ceil(Math.abs(sweep) / 15));
    const anchors: Anchor[] = Array.from({ length: steps + 1 }, (_, i) => {
      const a = rad(start + (sweep * i) / steps);
      return { point: { x: cx + (w / 2) * Math.cos(a), y: cy + (h / 2) * Math.sin(a) } };
    });
    if (spec.filled) anchors.push({ point: { x: cx, y: cy } });
    return pathNode('arc', [{ closed: spec.filled === true, anchors }], appearance, makeId);
  }
  if (spec.kind === 'spiral') {
    const segments = clamp(Math.round(spec.segments ?? 10), 1, 200);
    const decay = clamp(spec.decay ?? 80, 1, 99) / 100;
    const direction = spec.style === 'counterclockwise' ? -1 : 1;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const steps = segments * 16;
    const anchors: Anchor[] = Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      const angle = direction * t * segments * (Math.PI / 2);
      const scale = decay ** (t * segments);
      return {
        point: {
          x: cx + (w / 2) * scale * Math.cos(angle),
          y: cy + (h / 2) * scale * Math.sin(angle),
        },
      };
    });
    return pathNode('spiral', [{ closed: false, anchors }], appearance, makeId);
  }
  if (spec.kind === 'flare') {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const children: VectorNode[] = [
      createShapeNode({ kind: 'ellipse', x, y, width: w, height: h }, appearance, makeId),
    ];
    const halo = clamp(spec.haloRadius ?? w * 0.75, 1, 100000);
    children.push(
      createShapeNode(
        { kind: 'ellipse', x: cx - halo, y: cy - halo, width: halo * 2, height: halo * 2 },
        appearance,
        makeId,
      ),
    );
    const rings = clamp(Math.round(spec.rings ?? 4), 0, 50);
    for (let i = 1; i <= rings; i++) {
      const r = (halo * i) / (rings + 1) + w / 2;
      const offset = i * w * 0.35;
      children.push(
        createShapeNode(
          {
            kind: 'ellipse',
            x: cx + offset - r / 3,
            y: cy + offset * 0.6 - r / 3,
            width: (r * 2) / 3,
            height: (r * 2) / 3,
          },
          appearance,
          makeId,
        ),
      );
    }
    const rays = clamp(Math.round(spec.rays ?? 12), 0, 200);
    const rayAnchors: Subpath[] = Array.from({ length: rays }, (_, i) => {
      const a = (i / Math.max(1, rays)) * Math.PI * 2;
      return {
        closed: false,
        anchors: [
          { point: { x: cx, y: cy } },
          { point: { x: cx + halo * Math.cos(a), y: cy + halo * Math.sin(a) } },
        ],
      };
    });
    if (rays) children.push(pathNode('flare rays', rayAnchors, appearance, makeId));
    return {
      kind: 'group',
      id: makeId(),
      name: 'flare',
      children,
      appearance,
      visible: true,
      locked: false,
    };
  }
  // Grids: grouped lines, optional fill frame, skew shifts divider spacing.
  const children: VectorNode[] = [];
  if (spec.kind === 'polar-grid') {
    const concentric = clamp(Math.round(spec.concentricDividers ?? 4), 0, 200);
    const radial = clamp(Math.round(spec.radialDividers ?? 8), 0, 360);
    const skew = clamp(spec.skew ?? 0, -100, 100) / 100;
    for (let i = 0; i <= concentric; i++) {
      const t = concentric === 0 ? 1 : (i / concentric) ** (1 + skew * 0.5);
      children.push(
        createShapeNode(
          {
            kind: 'ellipse',
            x: x + (w * (1 - t)) / 2,
            y: y + (h * (1 - t)) / 2,
            width: w * t,
            height: h * t,
          },
          appearance,
          makeId,
        ),
      );
    }
    const cx = x + w / 2;
    const cy = y + h / 2;
    const lines: Subpath[] = Array.from({ length: radial }, (_, i) => {
      const a = (i / Math.max(1, radial)) * Math.PI * 2;
      return {
        closed: false,
        anchors: [
          { point: { x: cx, y: cy } },
          { point: { x: cx + (w / 2) * Math.cos(a), y: cy + (h / 2) * Math.sin(a) } },
        ],
      };
    });
    if (radial) children.push(pathNode('polar dividers', lines, appearance, makeId));
  } else {
    const rows = clamp(Math.round(spec.rows ?? 4), 0, 500);
    const columns = clamp(Math.round(spec.columns ?? 4), 0, 500);
    const skew = clamp(spec.skew ?? 0, -100, 100) / 100;
    if (spec.filled || spec.useOutsideAsFrame) {
      children.push(
        createShapeNode({ kind: 'rectangle', x, y, width: w, height: h }, appearance, makeId),
      );
    }
    const lines: Subpath[] = [];
    for (let i = spec.useOutsideAsFrame ? 1 : 0; i <= columns; i++) {
      const t = columns === 0 ? 0 : (i / columns) ** (1 + skew * 0.5);
      lines.push({
        closed: false,
        anchors: [{ point: { x: x + w * t, y } }, { point: { x: x + w * t, y: y + h } }],
      });
    }
    for (let i = spec.useOutsideAsFrame ? 1 : 0; i <= rows; i++) {
      const t = rows === 0 ? 0 : (i / rows) ** (1 - skew * 0.5);
      lines.push({
        closed: false,
        anchors: [{ point: { x, y: y + h * t } }, { point: { x: x + w, y: y + h * t } }],
      });
    }
    children.push(pathNode('grid lines', lines, appearance, makeId));
  }
  return {
    kind: 'group',
    id: makeId(),
    name: spec.kind,
    children,
    appearance,
    visible: true,
    locked: false,
  };
}

/** Arrow keys during a shape drag adjust sides/points/radius. */
export function arrowAdjustShape(
  spec: ShapeSpec,
  key: 'up' | 'down' | 'left' | 'right',
): ShapeSpec {
  const delta = key === 'up' || key === 'right' ? 1 : -1;
  if (spec.kind === 'polygon' || spec.kind === 'star') {
    return {
      ...spec,
      sides: clamp(Math.round(spec.sides ?? (spec.kind === 'star' ? 5 : 6)) + delta, 3, 1000),
    };
  }
  if (spec.kind === 'rounded-rectangle' || spec.kind === 'rectangle') {
    return { ...spec, cornerRadius: clamp((spec.cornerRadius ?? 0) + delta, 0, 100000) };
  }
  if (spec.kind === 'spiral')
    return { ...spec, segments: clamp((spec.segments ?? 10) + delta, 1, 200) };
  if (spec.kind === 'rectangular-grid') {
    return key === 'up' || key === 'down'
      ? { ...spec, rows: clamp((spec.rows ?? 4) + delta, 0, 500) }
      : { ...spec, columns: clamp((spec.columns ?? 4) + delta, 0, 500) };
  }
  return spec;
}

/** Tilde-drag: duplicate positions stepped along the drag vector. */
export function tildeDuplicateOffsets(drag: Vec, count: number): Vec[] {
  const n = clamp(Math.round(count), 0, 1000);
  return Array.from({ length: n }, (_, i) => {
    const t = n === 0 ? 0 : (i + 1) / (n + 1);
    return { x: drag.x * t, y: drag.y * t };
  });
}

/** Live properties readout for the Properties/Transform surface. */
export function shapeProperties(node: ShapeNode): Record<string, number | string> {
  const live = node.live ?? {};
  return {
    shape: node.shape,
    x: node.x,
    y: node.y,
    width: node.width,
    height: node.height,
    sides: node.sides ?? 0,
    cornerRadiusTL: live.cornerRadii?.[0] ?? 0,
    cornerRadiusTR: live.cornerRadii?.[1] ?? 0,
    cornerRadiusBR: live.cornerRadii?.[2] ?? 0,
    cornerRadiusBL: live.cornerRadii?.[3] ?? 0,
    pieStart: live.pieStart ?? 0,
    pieEnd: live.pieEnd ?? 360,
    starInnerRatio: live.starInnerRatio ?? 0,
    rotation: live.rotation ?? 0,
    length: node.shape === 'line' ? Math.hypot(node.width, node.height) : 0,
    angle: node.shape === 'line' ? (Math.atan2(node.height, node.width) * 180) / Math.PI : 0,
  };
}

/** Patch live parameters (widget/numeric edits); shape stays live. */
export function updateLiveShape(
  node: ShapeNode,
  patch: Partial<LiveShape> & { sides?: number | undefined },
): ShapeNode {
  const { sides, ...livePatch } = patch;
  let radii = livePatch.cornerRadii ?? node.live?.cornerRadii;
  if (radii && (livePatch.cornerRadiusLinked ?? node.live?.cornerRadiusLinked)) {
    const changed = radii.findIndex((r, i) => r !== node.live?.cornerRadii?.[i]);
    if (changed >= 0) {
      const changedRadius = radii[changed] ?? 0;
      radii = [changedRadius, changedRadius, changedRadius, changedRadius];
    }
  }
  return {
    ...node,
    sides: sides !== undefined ? clamp(Math.round(sides), 3, 1000) : node.sides,
    live: normalizeLiveShape({ ...node.live, ...livePatch, cornerRadii: radii }),
  };
}

/** Scale/rotate/reflect keep the shape live; radii scale with size. */
export function transformLiveShape(
  node: ShapeNode,
  transform: {
    scaleX?: number | undefined;
    scaleY?: number | undefined;
    rotate?: number | undefined;
    reflectX?: boolean | undefined;
    reflectY?: boolean | undefined;
  },
): ShapeNode {
  const scaleX = transform.scaleX ?? 1;
  const scaleY = transform.scaleY ?? 1;
  const radiusScale = Math.sqrt(Math.abs(scaleX * scaleY)) || 1;
  const radii = node.live?.cornerRadii?.map((r) => r * radiusScale) as LiveShape['cornerRadii'];
  const sourceTypes = node.live?.cornerTypes;
  const types: [CornerType, CornerType, CornerType, CornerType] | undefined = sourceTypes
    ? [sourceTypes[0], sourceTypes[1], sourceTypes[2], sourceTypes[3]]
    : undefined;
  if (types && transform.reflectX)
    [types[0], types[1], types[3], types[2]] = [types[1], types[0], types[2], types[3]];
  if (types && transform.reflectY)
    [types[0], types[3], types[1], types[2]] = [types[3], types[0], types[2], types[1]];
  const reflectedRadii: [number, number, number, number] | undefined = radii
    ? [radii[0] ?? 0, radii[1] ?? 0, radii[2] ?? 0, radii[3] ?? 0]
    : undefined;
  if (reflectedRadii && transform.reflectX)
    [reflectedRadii[0], reflectedRadii[1], reflectedRadii[3], reflectedRadii[2]] = [
      reflectedRadii[1],
      reflectedRadii[0],
      reflectedRadii[2],
      reflectedRadii[3],
    ];
  if (reflectedRadii && transform.reflectY)
    [reflectedRadii[0], reflectedRadii[3], reflectedRadii[1], reflectedRadii[2]] = [
      reflectedRadii[3],
      reflectedRadii[0],
      reflectedRadii[2],
      reflectedRadii[1],
    ];
  return {
    ...node,
    width: node.width * Math.abs(scaleX),
    height: node.height * Math.abs(scaleY),
    live: normalizeLiveShape({
      ...node.live,
      cornerRadii: reflectedRadii,
      cornerTypes: types,
      rotation: (node.live?.rotation ?? 0) + (transform.rotate ?? 0),
    }),
  };
}

/** Expand Shape: regular path preserving appearance and layer. */
export function expandShape(node: ShapeNode): VectorNode {
  return {
    kind: 'path',
    id: node.id,
    name: node.name,
    subpaths: liveShapeSubpaths(node),
    appearance: node.appearance,
    visible: node.visible,
    locked: node.locked,
    altText: node.altText,
    decorative: node.decorative,
    hyperlink: node.hyperlink,
    layerId: node.layerId,
  };
}

/** Geometric bounds ignore stroke; preview bounds include half stroke. */
export function shapeBounds(
  node: ShapeNode,
  mode: 'geometric' | 'preview' = 'geometric',
  strokeWidth = 0,
): { x: number; y: number; width: number; height: number } {
  const pts = liveShapeSubpaths(node).flatMap((sp) => sp.anchors.map((a) => a.point));
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const pad = mode === 'preview' ? strokeWidth / 2 : 0;
  const x = Math.min(...xs) - pad;
  const y = Math.min(...ys) - pad;
  return {
    x,
    y,
    width: Math.max(...xs) - Math.min(...xs) + pad * 2,
    height: Math.max(...ys) - Math.min(...ys) + pad * 2,
  };
}

/** Exact SVG element where the primitive maps 1:1, else null. */
export function shapeSvgElement(node: ShapeNode): string | null {
  if (node.live?.rotation) return null;
  const r = (n: number) => Math.round(n * 1000) / 1000;
  if (node.shape === 'rect') {
    const radii = node.live?.cornerRadii ?? [0, 0, 0, 0];
    if (!radii.every((v) => v === radii[0])) return null;
    if (node.live?.cornerTypes?.some((t) => t !== 'round')) return null;
    const rx = radii[0] ? ` rx="${r(radii[0])}"` : '';
    return `<rect x="${r(node.x)}" y="${r(node.y)}" width="${r(node.width)}" height="${r(node.height)}"${rx}/>`;
  }
  if (node.shape === 'ellipse') {
    if (node.live?.pieStart !== undefined) return null;
    const cx = r(node.x + node.width / 2);
    const cy = r(node.y + node.height / 2);
    if (node.width === node.height)
      return `<circle cx="${cx}" cy="${cy}" r="${r(node.width / 2)}"/>`;
    return `<ellipse cx="${cx}" cy="${cy}" rx="${r(node.width / 2)}" ry="${r(node.height / 2)}"/>`;
  }
  if (node.shape === 'polygon') {
    if (node.live?.cornerRadii?.[0]) return null;
    const points = (liveShapeSubpaths(node)[0]?.anchors ?? [])
      .map((a) => `${r(a.point.x)},${r(a.point.y)}`)
      .join(' ');
    return `<polygon points="${points}"/>`;
  }
  return `<line x1="${r(node.x)}" y1="${r(node.y)}" x2="${r(node.x + node.width)}" y2="${r(node.y + node.height)}"/>`;
}

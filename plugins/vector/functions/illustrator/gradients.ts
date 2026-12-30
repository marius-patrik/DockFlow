import { parseCssColor } from '@dockflow/lib/color/parse-css-color';
import { tintHex } from './colour';
import {
  type FreeformPoint,
  type GradientPaint,
  type GradientStop,
  type MeshPoint,
  newId,
  nodeBounds,
  type Paint,
  type Swatch,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from './model';

/** Gradient depth engine (parity §8 slice 22): stops + midpoints,
 * annotator vector, Gradient tool drag, freeform points/lines,
 * gradient mesh, stroke modes, dither, global/spot stop identity.
 * Pure functions shared by panel, renderer, SVG and server/MCP. */

export interface Rgba01 {
  r: number;
  g: number;
  b: number;
  a: number;
}
export interface GradientBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
export function gradientColorToRgba(color: string, opacity = 1): Rgba01 {
  const rgba = parseCssColor(color);
  if (!rgba) return { r: 0.2, g: 0.2, b: 0.2, a: opacity };
  return { r: rgba.r / 255, g: rgba.g / 255, b: rgba.b / 255, a: rgba.a * opacity };
}
/** Stop/point colour following global/spot swatch links + tint. */
export function gradientStopColor(
  stop: { color: string; swatchId?: string | undefined; tint?: number | undefined },
  swatches: Swatch[],
): string {
  const swatch = stop.swatchId ? swatches.find((s) => s.id === stop.swatchId) : undefined;
  const parent = swatch?.tintOf ? swatches.find((s) => s.id === swatch.tintOf) : undefined;
  const base = parent
    ? tintHex(parent.color, swatch?.tint ?? 100)
    : swatch?.global || swatch?.kind === 'spot'
      ? swatch.color
      : stop.color;
  return stop.tint !== undefined && stop.tint < 100 ? tintHex(base, stop.tint) : base;
}
const mix = (a: Rgba01, b: Rgba01, f: number): Rgba01 => ({
  r: a.r + (b.r - a.r) * f,
  g: a.g + (b.g - a.g) * f,
  b: a.b + (b.b - a.b) * f,
  a: a.a + (b.a - a.a) * f,
});
/** Sample stops at t with midpoint-diamond easing between neighbours. */
export function sampleGradientStops(
  stopsIn: GradientStop[],
  t: number,
  swatches: Swatch[],
): Rgba01 {
  const stops = [...stopsIn].sort((a, b) => a.offset - b.offset);
  if (stops.length === 0) return { r: 0, g: 0, b: 0, a: 0 };
  const clamped = clamp01(t);
  const first = stops[0];
  const last = stops[stops.length - 1];
  if (!first || !last) return { r: 0, g: 0, b: 0, a: 0 };
  if (clamped <= first.offset)
    return gradientColorToRgba(gradientStopColor(first, swatches), first.opacity);
  if (clamped >= last.offset)
    return gradientColorToRgba(gradientStopColor(last, swatches), last.opacity);
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (a === undefined || b === undefined) continue;
    if (clamped < a.offset || clamped > b.offset) continue;
    const span = b.offset - a.offset || 1;
    let f = (clamped - a.offset) / span;
    const mid = Math.min(0.99, Math.max(0.01, a.midpoint ?? 0.5));
    // Midpoint diamond: colour is 50% mixed at the midpoint position.
    f = f <= mid ? (f / mid) * 0.5 : 0.5 + ((f - mid) / (1 - mid)) * 0.5;
    return mix(
      gradientColorToRgba(gradientStopColor(a, swatches), a.opacity),
      gradientColorToRgba(gradientStopColor(b, swatches), b.opacity),
      f,
    );
  }
  return gradientColorToRgba(gradientStopColor(last, swatches), last.opacity);
}
const rgbaToHex = (c: Rgba01): string =>
  `#${[c.r, c.g, c.b]
    .map((v) =>
      Math.round(clamp01(v) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;

// --- Stop operations -------------------------------------------------------
export function addGradientStop(
  paint: GradientPaint,
  offset: number,
  swatches: Swatch[] = [],
): GradientPaint {
  const at = clamp01(offset);
  const sampled = sampleGradientStops(paint.stops, at, swatches);
  const stops = [...paint.stops, { offset: at, color: rgbaToHex(sampled), opacity: sampled.a }]
    .sort((a, b) => a.offset - b.offset)
    .slice(0, 64);
  return { ...paint, stops };
}
export function removeGradientStop(paint: GradientPaint, index: number): GradientPaint {
  if (paint.stops.length <= 2 || index < 0 || index >= paint.stops.length) return paint;
  return { ...paint, stops: paint.stops.filter((_, i) => i !== index) };
}
export function moveGradientStop(
  paint: GradientPaint,
  index: number,
  offset: number,
): GradientPaint {
  const stops = paint.stops.map((s, i) => (i === index ? { ...s, offset: clamp01(offset) } : s));
  stops.sort((a, b) => a.offset - b.offset);
  return { ...paint, stops };
}
export function setGradientStop(
  paint: GradientPaint,
  index: number,
  patch: Partial<GradientStop>,
): GradientPaint {
  const stops = paint.stops.map((s, i) =>
    i === index
      ? {
          ...s,
          ...patch,
          offset: patch.offset !== undefined ? clamp01(patch.offset) : s.offset,
          opacity: patch.opacity !== undefined ? clamp01(patch.opacity) : s.opacity,
          midpoint:
            patch.midpoint !== undefined
              ? Math.min(0.99, Math.max(0.01, patch.midpoint))
              : s.midpoint,
          tint: patch.tint !== undefined ? Math.min(100, Math.max(0, patch.tint)) : s.tint,
        }
      : s,
  );
  stops.sort((a, b) => a.offset - b.offset);
  return { ...paint, stops };
}
export function reverseGradient(paint: GradientPaint): GradientPaint {
  const stops = [...paint.stops]
    .reverse()
    .map((s) => ({ ...s, offset: 1 - s.offset, midpoint: s.midpoint ? 1 - s.midpoint : undefined }))
    .sort((a, b) => a.offset - b.offset);
  const vector = paint.vector
    ? { x1: paint.vector.x2, y1: paint.vector.y2, x2: paint.vector.x1, y2: paint.vector.y1 }
    : undefined;
  return { ...paint, stops, vector, angle: (paint.angle + 180) % 360 };
}

// --- Annotator geometry ----------------------------------------------------
/** Resolved annotator endpoints in document coordinates. */
export function gradientVector(
  paint: GradientPaint,
  bounds: GradientBounds,
): { start: Vec; end: Vec } {
  if (paint.vector) {
    return {
      start: {
        x: bounds.x + paint.vector.x1 * bounds.width,
        y: bounds.y + paint.vector.y1 * bounds.height,
      },
      end: {
        x: bounds.x + paint.vector.x2 * bounds.width,
        y: bounds.y + paint.vector.y2 * bounds.height,
      },
    };
  }
  const rad = (paint.angle * Math.PI) / 180;
  const cx = bounds.x + bounds.width / 2;
  const cy = bounds.y + bounds.height / 2;
  const extent =
    (Math.abs(bounds.width * Math.cos(rad)) + Math.abs(bounds.height * Math.sin(rad))) / 2 || 1;
  return {
    start: { x: cx - Math.cos(rad) * extent, y: cy - Math.sin(rad) * extent },
    end: { x: cx + Math.cos(rad) * extent, y: cy + Math.sin(rad) * extent },
  };
}
export function setGradientVector(
  paint: GradientPaint,
  vector: { x1: number; y1: number; x2: number; y2: number },
): GradientPaint {
  const angle =
    ((Math.atan2(vector.y2 - vector.y1, vector.x2 - vector.x1) * 180) / Math.PI + 360) % 360;
  return { ...paint, vector, angle };
}
/** Gradient tool (G) drag in document coordinates over object bounds. */
export function applyGradientDrag(
  paint: GradientPaint,
  from: Vec,
  to: Vec,
  bounds: GradientBounds,
): GradientPaint {
  const w = bounds.width || 1;
  const h = bounds.height || 1;
  return setGradientVector(paint, {
    x1: (from.x - bounds.x) / w,
    y1: (from.y - bounds.y) / h,
    x2: (to.x - bounds.x) / w,
    y2: (to.y - bounds.y) / h,
  });
}
export interface GradientAnnotator {
  start: Vec;
  end: Vec;
  stops: { index: number; point: Vec; color: string; offset: number }[];
  midpoints: { index: number; point: Vec; midpoint: number }[];
  focal?: Vec | undefined;
}
export function gradientAnnotator(
  paint: GradientPaint,
  bounds: GradientBounds,
  swatches: Swatch[] = [],
): GradientAnnotator {
  const { start, end } = gradientVector(paint, bounds);
  const at = (t: number): Vec => ({
    x: start.x + (end.x - start.x) * t,
    y: start.y + (end.y - start.y) * t,
  });
  const sorted = [...paint.stops].sort((a, b) => a.offset - b.offset);
  return {
    start,
    end,
    stops: sorted.map((s, index) => ({
      index,
      point: at(s.offset),
      color: gradientStopColor(s, swatches),
      offset: s.offset,
    })),
    midpoints: sorted.slice(0, -1).map((s, index) => {
      const next = sorted[index + 1] ?? s;
      const mid = s.midpoint ?? 0.5;
      return { index, point: at(s.offset + (next.offset - s.offset) * mid), midpoint: mid };
    }),
    focal: paint.focal
      ? { x: bounds.x + paint.focal.x * bounds.width, y: bounds.y + paint.focal.y * bounds.height }
      : undefined,
  };
}

// --- Freeform --------------------------------------------------------------
export function defaultFreeform(paint: GradientPaint): NonNullable<GradientPaint['freeform']> {
  if (paint.freeform && (paint.freeform.points.length > 0 || paint.freeform.lines.length > 0))
    return paint.freeform;
  const [a, b] = [paint.stops[0], paint.stops[paint.stops.length - 1]];
  return {
    mode: 'points',
    spread: 50,
    points: [
      {
        id: newId('ff'),
        x: 0.2,
        y: 0.5,
        color: a?.color ?? '#000000',
        opacity: a?.opacity ?? 1,
        swatchId: a?.swatchId,
      },
      {
        id: newId('ff'),
        x: 0.8,
        y: 0.5,
        color: b?.color ?? '#ffffff',
        opacity: b?.opacity ?? 1,
        swatchId: b?.swatchId,
      },
    ],
    lines: [],
  };
}
const withFreeform = (
  paint: GradientPaint,
  freeform: NonNullable<GradientPaint['freeform']>,
): GradientPaint => ({
  ...paint,
  gradientType: 'freeform',
  freeform,
});
export function addFreeformPoint(
  paint: GradientPaint,
  point: Partial<FreeformPoint>,
): GradientPaint {
  const ff = defaultFreeform(paint);
  return withFreeform(paint, {
    ...ff,
    points: [
      ...ff.points,
      {
        id: point.id ?? newId('ff'),
        x: clamp01(point.x ?? 0.5),
        y: clamp01(point.y ?? 0.5),
        color: point.color ?? '#4f8ff7',
        opacity: clamp01(point.opacity ?? 1),
        swatchId: point.swatchId,
      },
    ].slice(0, 128),
  });
}
export function updateFreeformPoint(
  paint: GradientPaint,
  pointId: string,
  patch: Partial<FreeformPoint>,
): GradientPaint {
  const ff = defaultFreeform(paint);
  const apply = (p: FreeformPoint): FreeformPoint =>
    p.id === pointId
      ? {
          ...p,
          ...patch,
          x: clamp01(patch.x ?? p.x),
          y: clamp01(patch.y ?? p.y),
          opacity: clamp01(patch.opacity ?? p.opacity),
        }
      : p;
  return withFreeform(paint, {
    ...ff,
    points: ff.points.map(apply),
    lines: ff.lines.map((line) => ({ ...line, stops: line.stops.map(apply) })),
  });
}
export function deleteFreeformPoint(paint: GradientPaint, pointId: string): GradientPaint {
  const ff = defaultFreeform(paint);
  return withFreeform(paint, {
    ...ff,
    points: ff.points.filter((p) => p.id !== pointId),
    lines: ff.lines
      .map((line) => ({ ...line, stops: line.stops.filter((p) => p.id !== pointId) }))
      .filter((line) => line.stops.length >= 2),
  });
}
export function addFreeformLine(
  paint: GradientPaint,
  stops: Partial<FreeformPoint>[],
): GradientPaint {
  const ff = defaultFreeform(paint);
  const lineStops = stops.map((s, i) => ({
    id: s.id ?? newId('ff'),
    x: clamp01(s.x ?? i / Math.max(1, stops.length - 1)),
    y: clamp01(s.y ?? 0.5),
    color: s.color ?? '#4f8ff7',
    opacity: clamp01(s.opacity ?? 1),
    swatchId: s.swatchId,
  }));
  if (lineStops.length < 2) return paint;
  return withFreeform(paint, {
    ...ff,
    mode: 'lines',
    lines: [...ff.lines, { id: newId('ff-line'), stops: lineStops }].slice(0, 32),
  });
}
export function deleteFreeformLine(paint: GradientPaint, lineId: string): GradientPaint {
  const ff = defaultFreeform(paint);
  return withFreeform(paint, { ...ff, lines: ff.lines.filter((l) => l.id !== lineId) });
}
function segmentDistance(
  u: number,
  v: number,
  a: FreeformPoint,
  b: FreeformPoint,
): { d: number; t: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy || 1e-9;
  const t = clamp01(((u - a.x) * dx + (v - a.y) * dy) / len2);
  return { d: Math.hypot(u - (a.x + dx * t), v - (a.y + dy * t)), t };
}
/** Inverse-distance freeform sampling; spread 1..100 sharpens falloff. */
export function sampleFreeform(
  paint: GradientPaint,
  u: number,
  v: number,
  swatches: Swatch[],
): Rgba01 {
  const ff = defaultFreeform(paint);
  const power = 1 + (ff.spread / 100) * 5;
  const sources: { color: Rgba01; d: number }[] = [];
  const push = (p: FreeformPoint, d: number) =>
    sources.push({ color: gradientColorToRgba(gradientStopColor(p, swatches), p.opacity), d });
  if (ff.mode === 'lines' && ff.lines.length > 0) {
    for (const line of ff.lines) {
      for (let i = 0; i < line.stops.length - 1; i++) {
        const a = line.stops[i];
        const b = line.stops[i + 1];
        if (a === undefined || b === undefined) continue;
        const { d, t } = segmentDistance(u, v, a, b);
        sources.push({
          color: mix(
            gradientColorToRgba(gradientStopColor(a, swatches), a.opacity),
            gradientColorToRgba(gradientStopColor(b, swatches), b.opacity),
            t,
          ),
          d,
        });
      }
    }
  } else {
    for (const p of ff.points) push(p, Math.hypot(u - p.x, v - p.y));
  }
  if (sources.length === 0) return sampleGradientStops(paint.stops, u, swatches);
  let r = 0,
    g = 0,
    b = 0,
    a = 0,
    total = 0;
  for (const s of sources) {
    const w = 1 / (s.d ** power + 1e-6);
    r += s.color.r * w;
    g += s.color.g * w;
    b += s.color.b * w;
    a += s.color.a * w;
    total += w;
  }
  return { r: r / total, g: g / total, b: b / total, a: a / total };
}

// --- Mesh ------------------------------------------------------------------
export function createGradientMesh(
  paint: GradientPaint,
  rows = 2,
  cols = 2,
  options: { appearance?: 'flat' | 'to-center' | 'to-edge'; highlight?: number } = {},
): GradientPaint {
  const r = Math.min(32, Math.max(1, Math.round(rows)));
  const c = Math.min(32, Math.max(1, Math.round(cols)));
  const base = paint.stops[0]?.color ?? '#4f8ff7';
  const end = paint.stops[paint.stops.length - 1]?.color ?? '#ffffff';
  const points: MeshPoint[] = [];
  for (let row = 0; row <= r; row++) {
    for (let col = 0; col <= c; col++) {
      const u = col / c;
      const v = row / r;
      const centre = 1 - Math.min(1, Math.hypot(u - 0.5, v - 0.5) * 2);
      let f = u;
      if (options.appearance === 'to-center') f = centre;
      if (options.appearance === 'to-edge') f = 1 - centre;
      const sampled = sampleGradientStops(paint.stops, f, []);
      const highlight = (options.highlight ?? 0) / 100;
      const lit =
        highlight > 0
          ? mix(sampled, { r: 1, g: 1, b: 1, a: sampled.a }, centre * highlight)
          : sampled;
      points.push({
        id: newId('mesh'),
        x: u,
        y: v,
        color: row === 0 && col === 0 ? base : row === r && col === c ? end : rgbaToHex(lit),
        opacity: sampled.a,
      });
    }
  }
  return { ...paint, gradientType: 'mesh', mesh: { rows: r, cols: c, points } };
}
export function meshPointOp(
  paint: GradientPaint,
  op:
    | { kind: 'update'; pointId: string; patch: Partial<MeshPoint> }
    | { kind: 'add-row'; at?: number }
    | { kind: 'add-col'; at?: number }
    | { kind: 'delete-row'; row: number }
    | { kind: 'delete-col'; col: number },
): GradientPaint {
  const mesh = paint.mesh ?? createGradientMesh(paint).mesh;
  if (!mesh) return paint;
  const { rows, cols } = mesh;
  const grid = (row: number, col: number) => mesh.points[row * (cols + 1) + col];
  if (op.kind === 'update') {
    return {
      ...paint,
      gradientType: 'mesh',
      mesh: {
        ...mesh,
        points: mesh.points.map((p) =>
          p.id === op.pointId
            ? {
                ...p,
                ...op.patch,
                x: clamp01(op.patch.x ?? p.x),
                y: clamp01(op.patch.y ?? p.y),
                opacity: clamp01(op.patch.opacity ?? p.opacity),
              }
            : p,
        ),
      },
    };
  }
  if (op.kind === 'add-row' || op.kind === 'add-col') {
    const at = clamp01(op.at ?? 0.5);
    const points: MeshPoint[] = [];
    const newRows = op.kind === 'add-row' ? rows + 1 : rows;
    const newCols = op.kind === 'add-col' ? cols + 1 : cols;
    for (let row = 0; row <= newRows; row++) {
      for (let col = 0; col <= newCols; col++) {
        const u = col / newCols;
        const v = row / newRows;
        const sampled = sampleMesh(paint, u, v, []);
        points.push({
          id: newId('mesh'),
          x: u,
          y: v,
          color: rgbaToHex(sampled),
          opacity: sampled.a,
        });
      }
    }
    void at;
    return { ...paint, gradientType: 'mesh', mesh: { rows: newRows, cols: newCols, points } };
  }
  if (op.kind === 'delete-row' && rows > 1 && op.row >= 0 && op.row <= rows) {
    const points = mesh.points.filter((_, i) => Math.floor(i / (cols + 1)) !== op.row);
    return { ...paint, mesh: { rows: rows - 1, cols, points } };
  }
  if (op.kind === 'delete-col' && cols > 1 && op.col >= 0 && op.col <= cols) {
    const points = mesh.points.filter((_, i) => i % (cols + 1) !== op.col);
    return { ...paint, mesh: { rows, cols: cols - 1, points } };
  }
  void grid;
  return paint;
}
export function sampleMesh(paint: GradientPaint, u: number, v: number, swatches: Swatch[]): Rgba01 {
  const mesh = paint.mesh;
  if (!mesh || mesh.points.length === 0) return sampleGradientStops(paint.stops, u, swatches);
  const { rows, cols, points } = mesh;
  const at = (row: number, col: number): MeshPoint =>
    points[Math.min(rows, Math.max(0, row)) * (cols + 1) + Math.min(cols, Math.max(0, col))] ??
    points[points.length - 1] ?? { id: '', x: 0, y: 0, color: '#000000', opacity: 1 };
  const cu = clamp01(u) * cols;
  const cv = clamp01(v) * rows;
  const col = Math.min(cols - 1, Math.floor(cu));
  const row = Math.min(rows - 1, Math.floor(cv));
  let fu = cu - col;
  let fv = cv - row;
  // Handle falloff: handles bend the interpolation weights.
  const tl = at(row, col);
  const bend = (handle?: { x: number; y: number }) =>
    handle ? Math.min(0.45, Math.hypot(handle.x, handle.y)) : 0;
  const bx = bend(tl.handleOut);
  const by = bend(tl.handleIn);
  if (bx > 0) fu = clamp01(fu + Math.sin(fu * Math.PI) * bx * 0.5);
  if (by > 0) fv = clamp01(fv + Math.sin(fv * Math.PI) * by * 0.5);
  const c = (p: MeshPoint) => gradientColorToRgba(gradientStopColor(p, swatches), p.opacity);
  return mix(
    mix(c(at(row, col)), c(at(row, col + 1)), fu),
    mix(c(at(row + 1, col)), c(at(row + 1, col + 1)), fu),
    fv,
  );
}
/** Expand a mesh-painted node into filled cell paths (parity §8). */
export function expandMesh(doc: VectorDocument, nodeId: string): VectorDocument {
  const node = doc.nodes.find((n) => n.id === nodeId);
  if (!node) return doc;
  const item = node.appearance.items.find(
    (i) => i.paint.type === 'gradient' && i.paint.gradientType === 'mesh',
  );
  if (!item || item.paint.type !== 'gradient' || !item.paint.mesh) return doc;
  const paint = item.paint;
  const mesh = item.paint.mesh;
  const bounds = nodeBounds(node);
  const { rows, cols } = mesh;
  const cells: VectorNode[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = bounds.x + (col / cols) * bounds.width;
      const y = bounds.y + (row / rows) * bounds.height;
      const w = bounds.width / cols;
      const h = bounds.height / rows;
      const sampled = sampleMesh(paint, (col + 0.5) / cols, (row + 0.5) / rows, doc.swatches);
      cells.push({
        kind: 'path',
        id: newId('mesh-cell'),
        name: `Mesh cell ${row + 1},${col + 1}`,
        layerId: node.layerId,
        visible: true,
        locked: false,
        opacity: 1,
        blendMode: 'normal',
        appearance: {
          opacity: 1,
          items: [
            {
              id: newId('fill'),
              kind: 'fill',
              paint: { type: 'solid', color: rgbaToHex(sampled) },
              opacity: sampled.a,
              blendMode: 'normal',
              visible: true,
            },
          ],
        },
        subpaths: [
          {
            closed: true,
            anchors: [
              { point: { x, y } },
              { point: { x: x + w, y } },
              { point: { x: x + w, y: y + h } },
              { point: { x, y: y + h } },
            ],
          },
        ],
      } as VectorNode);
    }
  }
  return { ...doc, nodes: doc.nodes.flatMap((n) => (n.id === nodeId ? cells : [n])) };
}
/** Release mesh object back to a linear gradient (status-preserving). */
export function releaseMesh(paint: GradientPaint): GradientPaint {
  return { ...paint, gradientType: 'linear', mesh: undefined };
}

// --- Sampling at a document point ------------------------------------------
export interface GradientSampleContext {
  /** Stroke-local coordinates 0..1 for along/across stroke modes. */
  strokeU?: number | undefined;
  strokeV?: number | undefined;
}
export function sampleGradientAt(
  paint: GradientPaint,
  point: Vec,
  bounds: GradientBounds,
  swatches: Swatch[],
  context: GradientSampleContext = {},
): Rgba01 {
  const u = bounds.width ? (point.x - bounds.x) / bounds.width : 0.5;
  const v = bounds.height ? (point.y - bounds.y) / bounds.height : 0.5;
  let sampled: Rgba01;
  if (paint.gradientType === 'freeform') {
    sampled = sampleFreeform(paint, clamp01(u), clamp01(v), swatches);
  } else if (paint.gradientType === 'mesh') {
    sampled = sampleMesh(paint, clamp01(u), clamp01(v), swatches);
  } else if (paint.gradientType === 'radial') {
    const centre = paint.vector ? { x: paint.vector.x1, y: paint.vector.y1 } : { x: 0.5, y: 0.5 };
    const focal = paint.focal ?? centre;
    const radius = paint.vector
      ? Math.max(
          0.01,
          Math.hypot(paint.vector.x2 - paint.vector.x1, paint.vector.y2 - paint.vector.y1),
        )
      : 0.5;
    const aspect = paint.aspectRatio || 1;
    const d = Math.hypot((u - focal.x) / radius, ((v - focal.y) / radius) * aspect);
    sampled = sampleGradientStops(paint.stops, d, swatches);
  } else {
    let t: number;
    if (paint.strokeMode === 'along' && context.strokeU !== undefined) t = context.strokeU;
    else if (paint.strokeMode === 'across' && context.strokeV !== undefined) t = context.strokeV;
    else if (paint.vector) {
      const dx = paint.vector.x2 - paint.vector.x1;
      const dy = paint.vector.y2 - paint.vector.y1;
      const len2 = dx * dx + dy * dy || 1e-9;
      t = ((u - paint.vector.x1) * dx + (v - paint.vector.y1) * dy) / len2;
    } else {
      const rad = (paint.angle * Math.PI) / 180;
      const dx = Math.cos(rad);
      const dy = Math.sin(rad);
      const extent = Math.abs(dx) + Math.abs(dy) || 1;
      t = 0.5 + ((u - 0.5) * dx + (v - 0.5) * dy) / extent;
    }
    sampled = sampleGradientStops(paint.stops, t, swatches);
  }
  if (paint.dither) {
    // Deterministic hash dither, ±0.5/255 per channel.
    const hash = Math.sin(point.x * 127.1 + point.y * 311.7) * 43758.5453;
    const noise = (hash - Math.floor(hash) - 0.5) / 255;
    sampled = {
      r: clamp01(sampled.r + noise),
      g: clamp01(sampled.g + noise),
      b: clamp01(sampled.b + noise),
      a: sampled.a,
    };
  }
  return sampled;
}

// --- Document operations ---------------------------------------------------
export function setGradientOnNode(
  doc: VectorDocument,
  nodeId: string,
  itemId: string | null,
  paint: GradientPaint,
): VectorDocument {
  const mapNode = (node: VectorNode): VectorNode => {
    if (node.id !== nodeId) {
      return node.kind === 'group' ? { ...node, children: node.children.map(mapNode) } : node;
    }
    let done = false;
    const items = node.appearance.items.map((item) => {
      if (done) return item;
      if (itemId ? item.id === itemId : item.kind === 'fill') {
        done = true;
        return { ...item, paint: structuredClone(paint) as Paint };
      }
      return item;
    });
    if (!done)
      items.unshift({
        id: newId('fill'),
        kind: 'fill',
        paint: structuredClone(paint) as Paint,
        opacity: 1,
        blendMode: 'normal',
        visible: true,
      });
    return { ...node, appearance: { ...node.appearance, items } };
  };
  return { ...doc, nodes: doc.nodes.map(mapNode) };
}
export function applyGradientToSelection(
  doc: VectorDocument,
  nodeIds: string[],
  paint: GradientPaint,
  target: 'fill' | 'stroke' = 'fill',
): VectorDocument {
  let next = doc;
  for (const nodeId of nodeIds) {
    const node = next.nodes.find((n) => n.id === nodeId);
    const item = node?.appearance.items.find((i) => i.kind === target);
    next = setGradientOnNode(next, nodeId, item?.id ?? null, paint);
  }
  return next;
}
export function defaultGradientPaint(): GradientPaint {
  return {
    type: 'gradient',
    gradientType: 'linear',
    angle: 0,
    aspectRatio: 1,
    stops: [
      { offset: 0, color: '#000000', opacity: 1 },
      { offset: 1, color: '#ffffff', opacity: 1 },
    ],
  };
}

/** Part 2 of 2 — split from ../drawing.ts; entry re-exports all parts. */
import {
  flattenSubpath,
  newId,
  nodeBounds,
  nodeSubpaths,
  type Subpath,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from '../model';
import { fitAnchors, joinNodes, simplifyPolyline } from '../path-ops';
import { constrainAngle } from '../shapes';
import type { DrawingOptions } from './part-01';
import {
  asPath,
  clamp,
  defaultDrawingOptions,
  dist,
  distanceToStroke,
  erasePathSections,
  lerp,
  normalizeDrawingOptions,
  simplifyClosedRing,
} from './part-01';

/**
 * Join tool: brush over two endpoints/gaps — endpoints inside the
 * brush are trimmed back to the brush edge, then joined (a single
 * open path whose both ends are brushed closes).
 */
export function joinWithBrush(
  doc: VectorDocument,
  stroke: Vec[],
  radius: number,
): { document: VectorDocument; joinedIds: string[] } {
  const brushed: { node: VectorNode; atStart: boolean }[] = [];
  for (const node of doc.nodes) {
    if (node.kind !== 'path' || !node.visible || node.locked) continue;
    for (const sp of node.subpaths) {
      if (sp.closed || sp.anchors.length < 2) continue;
      const firstAnchor = sp.anchors[0];
      const lastAnchor = sp.anchors[sp.anchors.length - 1];
      if (firstAnchor && distanceToStroke(firstAnchor.point, stroke) <= radius)
        brushed.push({ node, atStart: true });
      if (lastAnchor && distanceToStroke(lastAnchor.point, stroke) <= radius)
        brushed.push({ node, atStart: false });
    }
  }
  const uniqueIds = [...new Set(brushed.map((b) => b.node.id))];
  if (brushed.length < 2) return { document: doc, joinedIds: [] };
  if (uniqueIds.length === 1) {
    const node = brushed[0]?.node;
    if (!node || node.kind !== 'path') return { document: doc, joinedIds: [] };
    const closedNode: VectorNode = {
      ...node,
      subpaths: node.subpaths.map((sp) => (sp.closed ? sp : { closed: true, anchors: sp.anchors })),
    };
    return {
      document: {
        ...doc,
        nodes: doc.nodes.map((n) => (n.id === node.id ? closedNode : n)),
      },
      joinedIds: uniqueIds,
    };
  }
  const operands = uniqueIds
    .map((id) => doc.nodes.find((n) => n.id === id))
    .filter((n): n is VectorNode => Boolean(n));
  const joined = joinNodes(operands, false);
  if (!joined) return { document: doc, joinedIds: [] };
  const firstIndex = Math.min(...uniqueIds.map((id) => doc.nodes.findIndex((n) => n.id === id)));
  const rest = doc.nodes.filter((n) => !uniqueIds.includes(n.id));
  rest.splice(firstIndex, 0, { ...joined, id: uniqueIds[0] ?? joined.id });
  return { document: { ...doc, nodes: rest }, joinedIds: uniqueIds };
}

// --- Knife -----------------------------------------------------------------

export const segmentIntersection = (
  a: Vec,
  b: Vec,
  c: Vec,
  d: Vec,
): { point: Vec; t: number; u: number } | null => {
  const r = { x: b.x - a.x, y: b.y - a.y };
  const s = { x: d.x - c.x, y: d.y - c.y };
  const denom = r.x * s.y - r.y * s.x;
  if (Math.abs(denom) < 1e-9) return null;
  const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / denom;
  const u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / denom;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { point: lerp(a, b, t), t, u };
};
/** Split one closed polygon by a cutting polyline through it. */
export function splitPolygon(polygon: Vec[], cut: Vec[]): Vec[][] | null {
  const hits: { point: Vec; edge: number; t: number; cutIndex: number; u: number }[] = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    if (a === undefined || b === undefined) continue;
    for (let j = 0; j < cut.length - 1; j++) {
      const cutA = cut[j];
      const cutB = cut[j + 1];
      if (!cutA || !cutB) continue;
      const hit = segmentIntersection(a, b, cutA, cutB);
      if (hit) hits.push({ point: hit.point, edge: i, t: hit.t, cutIndex: j, u: hit.u });
    }
  }
  if (hits.length < 2) return null;
  hits.sort((x, y) => x.cutIndex + x.u - (y.cutIndex + y.u));
  const first = hits[0];
  const last = hits[hits.length - 1];
  if (!first || !last) return null;
  const cutMiddle = [first.point, ...cut.slice(first.cutIndex + 1, last.cutIndex + 1), last.point];
  const walk = (from: NonNullable<typeof first>, to: NonNullable<typeof last>): Vec[] => {
    const out = [from.point];
    let i = (from.edge + 1) % polygon.length;
    let guard = 0;
    while (i !== (to.edge + 1) % polygon.length && guard++ <= polygon.length + 1) {
      const vertex = polygon[i];
      if (vertex) out.push(vertex);
      i = (i + 1) % polygon.length;
    }
    out.push(to.point);
    return out;
  };
  const sideA = [...walk(first, last), ...cutMiddle.slice(1, -1).reverse()];
  const sideB = [...walk(last, first), ...cutMiddle.slice(1, -1)];
  return [sideA, sideB].filter((side) => side.length >= 3);
}
/**
 * Knife: freehand cut through objects (Alt = straight line between
 * the drag endpoints). Closed shapes split into two filled pieces;
 * open paths split at crossings.
 */
export function knifeCut(node: VectorNode, cutPoints: Vec[], straight = false): VectorNode[] {
  const path = asPath(node);
  if (!path || cutPoints.length < 2) return [node];
  const cut = straight
    ? [
        (() => {
          const a = cutPoints[0] ?? { x: 0, y: 0 };
          const b = cutPoints[cutPoints.length - 1] ?? a;
          const d = { x: b.x - a.x, y: b.y - a.y };
          const len = Math.hypot(d.x, d.y) || 1;
          const ext = 10000;
          return { x: a.x - (d.x / len) * ext, y: a.y - (d.y / len) * ext };
        })(),
        (() => {
          const a = cutPoints[0] ?? { x: 0, y: 0 };
          const b = cutPoints[cutPoints.length - 1] ?? a;
          const d = { x: b.x - a.x, y: b.y - a.y };
          const len = Math.hypot(d.x, d.y) || 1;
          const ext = 10000;
          return { x: b.x + (d.x / len) * ext, y: b.y + (d.y / len) * ext };
        })(),
      ]
    : cutPoints;
  const pieces: Subpath[][] = [];
  let changed = false;
  for (const sp of path.subpaths) {
    if (sp.closed) {
      const polygon = simplifyClosedRing(flattenSubpath(sp, 16), 0.25);
      const split = splitPolygon(polygon, cut);
      if (split) {
        changed = true;
        for (const side of split) pieces.push([{ closed: true, anchors: fitAnchors(side, true) }]);
        continue;
      }
      pieces.push([sp]);
    } else {
      const flat = flattenSubpath(sp, 16);
      const runs: Vec[][] = [];
      const flatFirst = flat[0];
      let current: Vec[] = flatFirst ? [flatFirst] : [];
      for (let i = 0; i < flat.length - 1; i++) {
        const flatA = flat[i];
        const flatB = flat[i + 1];
        if (!flatA || !flatB) continue;
        let crossed: Vec | null = null;
        for (let j = 0; j < cut.length - 1; j++) {
          const cutA = cut[j];
          const cutB = cut[j + 1];
          if (!cutA || !cutB) continue;
          const hit = segmentIntersection(flatA, flatB, cutA, cutB);
          if (hit) crossed = hit.point;
        }
        if (crossed) {
          current.push(crossed);
          runs.push(current);
          current = [crossed];
          changed = true;
        }
        current.push(flatB);
      }
      runs.push(current);
      for (const run of runs.filter((r) => {
        const runFirst = r[0];
        const runLast = r[r.length - 1];
        return (
          r.length >= 2 &&
          runFirst !== undefined &&
          runLast !== undefined &&
          dist(runFirst, runLast) > 0.01
        );
      }))
        pieces.push([{ closed: false, anchors: fitAnchors(simplifyPolyline(run, 0.5), false) }]);
    }
  }
  if (!changed) return [node];
  return pieces.map((subpaths, i) => ({
    ...path,
    id: i === 0 ? path.id : newId(),
    name: i === 0 ? path.name : `${path.name} (cut)`,
    subpaths,
  }));
}

// --- Blob Brush / Eraser ---------------------------------------------------

export interface StylusSample {
  pressure?: number | undefined;
  tiltX?: number | undefined;
  tiltY?: number | undefined;
  rotation?: number | undefined;
}
/** Stylus nib radius factor from pressure/tilt/rotation input. */
export function stylusNibFactor(
  options: Partial<DrawingOptions>,
  sample: StylusSample = {},
): number {
  const opts = normalizeDrawingOptions({ ...defaultDrawingOptions(), ...options });
  const pressure = clamp(sample.pressure ?? 0.5, 0, 1);
  const pressureFactor = 1 - (opts.pressureVariation / 100) * (1 - pressure);
  const tilt = Math.hypot(sample.tiltX ?? 0, sample.tiltY ?? 0);
  const tiltFactor = 1 + clamp(tilt, 0, 90) / 180;
  return Math.max(0.05, pressureFactor * tiltFactor);
}
/**
 * Blob Brush outline: elliptical nib (size/angle/roundness, pressure
 * variation per sample) swept along the stroke into a filled ring.
 */
export function blobOutline(
  points: Vec[],
  options: Partial<DrawingOptions> = {},
  samples: StylusSample[] = [],
): Subpath {
  const opts = normalizeDrawingOptions({ ...defaultDrawingOptions(), ...options });
  const angle = ((opts.brushAngle + (samples[0]?.rotation ?? 0)) * Math.PI) / 180;
  const left: Vec[] = [];
  const right: Vec[] = [];
  points.forEach((p, i) => {
    const prev = points[Math.max(0, i - 1)] ?? p;
    const next = points[Math.min(points.length - 1, i + 1)] ?? p;
    const dir = Math.atan2(next.y - prev.y, next.x - prev.x);
    const radius = (opts.brushSize / 2) * stylusNibFactor(opts, samples[i]);
    const minor = radius * (opts.brushRoundness / 100);
    // Ellipse radius in the direction perpendicular to travel.
    const rel = dir + Math.PI / 2 - angle;
    const r =
      (radius * Math.max(minor, 0.01)) /
      Math.hypot(minor * Math.cos(rel), radius * Math.sin(rel) || 0.01);
    const nx = Math.cos(dir + Math.PI / 2);
    const ny = Math.sin(dir + Math.PI / 2);
    left.push({ x: p.x + nx * r, y: p.y + ny * r });
    right.push({ x: p.x - nx * r, y: p.y - ny * r });
  });
  const ring = [...left, ...right.reverse()];
  return {
    closed: true,
    anchors: fitAnchors(simplifyClosedRing(ring, 0.5), true),
  };
}
/**
 * Blob merge: a new blob overlapping an existing filled path with the
 * same fill joins it as one compound filled node.
 */
export function mergeBlob(
  doc: VectorDocument,
  blob: VectorNode,
): { document: VectorDocument; mergedInto: string | null } {
  if (blob.kind !== 'path')
    return { document: { ...doc, nodes: [...doc.nodes, blob] }, mergedInto: null };
  const blobBounds = nodeBounds(blob);
  const target = [...doc.nodes].reverse().find((n) => {
    if (n.kind !== 'path' || n.locked || !n.visible) return false;
    const b = nodeBounds(n);
    return (
      blobBounds.x < b.x + b.width &&
      blobBounds.x + blobBounds.width > b.x &&
      blobBounds.y < b.y + b.height &&
      blobBounds.y + blobBounds.height > b.y
    );
  });
  if (!target || target.kind !== 'path')
    return { document: { ...doc, nodes: [...doc.nodes, blob] }, mergedInto: null };
  const merged: VectorNode = {
    ...target,
    subpaths: [...target.subpaths, ...blob.subpaths],
  };
  return {
    document: { ...doc, nodes: doc.nodes.map((n) => (n.id === target.id ? merged : n)) },
    mergedInto: target.id,
  };
}
/**
 * Eraser: closed filled artwork gains an even-odd erased hole from
 * the brush outline; open paths lose the brushed sections.
 */
export function eraserStroke(
  doc: VectorDocument,
  points: Vec[],
  options: Partial<DrawingOptions> = {},
  samples: StylusSample[] = [],
): VectorDocument {
  const opts = normalizeDrawingOptions({ ...defaultDrawingOptions(), ...options });
  const hole = blobOutline(points, opts, samples);
  const nodes: VectorNode[] = [];
  for (const node of doc.nodes) {
    if (node.locked || !node.visible || (node.kind !== 'path' && node.kind !== 'shape')) {
      nodes.push(node);
      continue;
    }
    const b = nodeBounds(node);
    const hb = nodeBounds({
      kind: 'path',
      id: 'eraser',
      name: 'eraser',
      subpaths: [hole],
      appearance: node.appearance,
      visible: true,
      locked: false,
    });
    const overlaps =
      hb.x < b.x + b.width &&
      hb.x + hb.width > b.x &&
      hb.y < b.y + b.height &&
      hb.y + hb.height > b.y;
    if (!overlaps) {
      nodes.push(node);
      continue;
    }
    const path = asPath(node);
    if (!path) {
      nodes.push(node);
      continue;
    }
    if (path.subpaths.some((sp) => sp.closed)) {
      nodes.push({
        ...path,
        fillRule: 'evenodd',
        subpaths: [...path.subpaths, hole],
      });
    } else {
      nodes.push(...erasePathSections(path, points, opts.brushSize / 2));
    }
  }
  return { ...doc, nodes };
}

// --- Drawing modes / snap / guides -----------------------------------------

export type DrawingMode = 'normal' | 'behind' | 'inside';
/**
 * Insert artwork per drawing mode: Normal on top, Behind at the back
 * (behind the selected object when given), Inside clipped by the
 * selected container object/group.
 */
export function insertWithDrawingMode(
  doc: VectorDocument,
  node: VectorNode,
  mode: DrawingMode,
  containerId?: string | null,
): { document: VectorDocument; nodeId: string } {
  const placed = { ...node, layerId: node.layerId ?? doc.activeLayerId };
  if (mode === 'behind') {
    const at = containerId ? doc.nodes.findIndex((n) => n.id === containerId) : 0;
    const nodes = [...doc.nodes];
    nodes.splice(Math.max(0, at), 0, placed);
    return { document: { ...doc, nodes }, nodeId: placed.id };
  }
  if (mode === 'inside' && containerId) {
    const container = doc.nodes.find((n) => n.id === containerId);
    if (container) {
      const group: VectorNode = {
        kind: 'group',
        id: newId('clip'),
        name: `Draw Inside ${container.name}`,
        clip: true,
        clipAppearanceRetained: true,
        children: [placed, container],
        appearance: { items: [], opacity: 1 },
        visible: true,
        locked: false,
        layerId: container.layerId ?? doc.activeLayerId,
      };
      return {
        document: {
          ...doc,
          nodes: doc.nodes.map((n) => (n.id === containerId ? group : n)),
        },
        nodeId: placed.id,
      };
    }
  }
  return { document: { ...doc, nodes: [...doc.nodes, placed] }, nodeId: placed.id };
}
export interface SnapResult {
  point: Vec;
  snappedTo: 'anchor' | 'grid' | 'pixel' | 'glyph' | null;
}
/** Snap a drawing point to anchors, glyph bounds, grid, or pixels. */
export function snapDrawingPoint(
  doc: VectorDocument,
  point: Vec,
  options: {
    tolerance?: number | undefined;
    snapToPoint?: boolean;
    snapToGrid?: boolean;
    gridSpacing?: number;
    snapToPixel?: boolean;
    snapToGlyph?: boolean;
  } = {},
): SnapResult {
  const tolerance = options.tolerance ?? 6;
  if (options.snapToPoint) {
    let best: Vec | null = null;
    let bestD = tolerance;
    for (const node of doc.nodes) {
      for (const sp of nodeSubpaths(node))
        for (const a of sp.anchors) {
          const d = dist(point, a.point);
          if (d < bestD) {
            bestD = d;
            best = a.point;
          }
        }
    }
    if (best) return { point: best, snappedTo: 'anchor' };
  }
  if (options.snapToGlyph) {
    for (const node of doc.nodes) {
      if (node.kind !== 'text') continue;
      const b = nodeBounds(node);
      const xs = [b.x, b.x + b.width / 2, b.x + b.width];
      const ys = [b.y, b.y + b.height];
      const x = xs.find((v) => Math.abs(v - point.x) <= tolerance);
      const y = ys.find((v) => Math.abs(v - point.y) <= tolerance);
      if (x !== undefined || y !== undefined)
        return { point: { x: x ?? point.x, y: y ?? point.y }, snappedTo: 'glyph' };
    }
  }
  if (options.snapToGrid && options.gridSpacing) {
    const g = options.gridSpacing;
    const snapped = { x: Math.round(point.x / g) * g, y: Math.round(point.y / g) * g };
    if (dist(point, snapped) <= tolerance) return { point: snapped, snappedTo: 'grid' };
  }
  if (options.snapToPixel) {
    const snapped = { x: Math.round(point.x), y: Math.round(point.y) };
    if (dist(point, snapped) <= tolerance) return { point: snapped, snappedTo: 'pixel' };
  }
  return { point, snappedTo: null };
}
export interface SmartGuide {
  orientation: 'horizontal' | 'vertical';
  position: number;
  kind: 'edge' | 'centre' | 'anchor' | 'intersection' | 'tangent';
  label: string;
  /** Diagonal guides (intersection/tangent) carry explicit endpoints. */
  from?: Vec;
  to?: Vec;
  point?: Vec;
}
/** Smart Guides while drawing: alignment/anchor/intersection hints. */
export function smartGuides(doc: VectorDocument, point: Vec, tolerance = 6): SmartGuide[] {
  const guides: SmartGuide[] = [];
  for (const node of doc.nodes) {
    if (!node.visible) continue;
    const b = nodeBounds(node);
    const xs: [number, SmartGuide['kind']][] = [
      [b.x, 'edge'],
      [b.x + b.width / 2, 'centre'],
      [b.x + b.width, 'edge'],
    ];
    const ys: [number, SmartGuide['kind']][] = [
      [b.y, 'edge'],
      [b.y + b.height / 2, 'centre'],
      [b.y + b.height, 'edge'],
    ];
    for (const [x, kind] of xs)
      if (Math.abs(x - point.x) <= tolerance)
        guides.push({ orientation: 'vertical', position: x, kind, label: `${node.name} ${kind}` });
    for (const [y, kind] of ys)
      if (Math.abs(y - point.y) <= tolerance)
        guides.push({
          orientation: 'horizontal',
          position: y,
          kind,
          label: `${node.name} ${kind}`,
        });
    for (const sp of nodeSubpaths(node))
      for (const a of sp.anchors)
        if (dist(point, a.point) <= tolerance)
          guides.push({
            orientation: 'vertical',
            position: a.point.x,
            kind: 'anchor',
            label: `${node.name} anchor`,
          });
  }
  return guides.slice(0, 12);
}
/** Shift-constrained drawing honouring the constrain-angle preference. */
export function constrainDrawingPoint(
  start: Vec,
  end: Vec,
  shift: boolean,
  constrainAngleDegrees = 0,
): Vec {
  return shift ? constrainAngle(start, end, constrainAngleDegrees) : end;
}

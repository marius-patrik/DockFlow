/** Part 4 of 4 — split from ../model.ts; entry re-exports all parts. */
import { liveShapeSubpaths, normalizeLiveShape } from '../shapes';
import type {
  Appearance,
  AppearanceItem,
  BlendMode,
  FreeformPoint,
  GradientPaint,
  GradientStop,
  LiveEffect,
  MeshPoint,
  Paint,
  PatternMotif,
  PatternTileType,
  Subpath,
  Vec,
} from './part-01';
import type { VectorNode } from './part-02';
import { newId } from './part-02';
import {
  defaultStrokeStyle,
  fillItem,
  normalizeCompoundShape,
  normalizeLivePaint,
  solidPaint,
  strokeItem,
} from './part-03';

export function normalizeNode(node: VectorNode): VectorNode {
  const base = { ...node, appearance: normalizeAppearance(node.appearance) };
  if (base.kind === 'group') {
    return {
      ...base,
      livePaint: normalizeLivePaint(base.livePaint),
      shaper: base.shaper
        ? {
            scribbleWidth: Math.min(200, Math.max(1, Number(base.shaper.scribbleWidth) || 24)),
          }
        : undefined,
      compoundShape: normalizeCompoundShape(base.compoundShape),
      children: (base.children ?? []).map(normalizeNode),
      opacityMask: base.opacityMask
        ? { ...base.opacityMask, nodes: (base.opacityMask.nodes ?? []).map(normalizeNode) }
        : undefined,
    };
  }
  if (base.kind === 'shape') return { ...base, live: normalizeLiveShape(base.live) };
  return base;
}

export const clamp01 = (n: unknown, fallback: number): number =>
  typeof n === 'number' && Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback;
export const finiteOr = (n: unknown, fallback: number): number =>
  typeof n === 'number' && Number.isFinite(n) ? n : fallback;
/** Junk-tolerant paint normalisation (gradient depth fields, §8). */
export function normalizePaint(input: unknown): Paint {
  const raw = (input ?? {}) as Record<string, unknown>;
  if (raw.type === 'none') return { type: 'none' };
  if (raw.type === 'pattern') {
    const motifs = ['stripes', 'dots', 'checker', 'crosshatch', 'grid'];
    const tileTypes = ['grid', 'brick-row', 'brick-column', 'hex-column', 'hex-row'];
    const ed = (raw.editing ?? null) as Record<string, unknown> | null;
    return {
      type: 'pattern',
      motif: (motifs.includes(raw.motif as string) ? raw.motif : 'dots') as PatternMotif,
      foreground: typeof raw.foreground === 'string' ? raw.foreground : '#000000',
      background: typeof raw.background === 'string' ? raw.background : null,
      scale: Math.min(2000, Math.max(2, finiteOr(raw.scale, 24))),
      rotation: finiteOr(raw.rotation, 0),
      offsetX: finiteOr(raw.offsetX, 0),
      offsetY: finiteOr(raw.offsetY, 0),
      tileType: tileTypes.includes(raw.tileType as string)
        ? (raw.tileType as PatternTileType)
        : undefined,
      tileWidth:
        typeof raw.tileWidth === 'number' ? Math.min(2000, Math.max(2, raw.tileWidth)) : undefined,
      tileHeight:
        typeof raw.tileHeight === 'number'
          ? Math.min(2000, Math.max(2, raw.tileHeight))
          : undefined,
      overlapFront: typeof raw.overlapFront === 'boolean' ? raw.overlapFront : undefined,
      swatchId: typeof raw.swatchId === 'string' ? raw.swatchId : undefined,
      artwork: Array.isArray(raw.artwork) ? (raw.artwork as VectorNode[]).slice(0, 256) : undefined,
      scaleX: typeof raw.scaleX === 'number' ? Math.min(20, Math.max(0.05, raw.scaleX)) : undefined,
      scaleY: typeof raw.scaleY === 'number' ? Math.min(20, Math.max(0.05, raw.scaleY)) : undefined,
      editing: ed
        ? {
            dimCopies: ed.dimCopies !== false,
            showTileEdge: ed.showTileEdge !== false,
            copies: Math.min(9, Math.max(1, Math.round(finiteOr(ed.copies, 5)))),
            fade: clamp01(ed.fade, 0.5),
          }
        : undefined,
    };
  }
  if (raw.type !== 'gradient') {
    return {
      type: 'solid',
      color: typeof raw.color === 'string' ? raw.color : '#000000',
      swatchId: typeof raw.swatchId === 'string' ? raw.swatchId : undefined,
      tint: typeof raw.tint === 'number' ? Math.min(100, Math.max(0, raw.tint)) : undefined,
    };
  }
  const point = (p: unknown, index: number): FreeformPoint | null => {
    const r = (p ?? {}) as Record<string, unknown>;
    if (typeof r.color !== 'string') return null;
    return {
      id: typeof r.id === 'string' && r.id ? r.id : `ff-${index + 1}`,
      x: clamp01(r.x, 0.5),
      y: clamp01(r.y, 0.5),
      color: r.color,
      opacity: clamp01(r.opacity, 1),
      swatchId: typeof r.swatchId === 'string' ? r.swatchId : undefined,
    };
  };
  const stopsRaw = Array.isArray(raw.stops) ? raw.stops : [];
  const stops: GradientStop[] = stopsRaw
    .map((stop, index) => {
      const r = (stop ?? {}) as Record<string, unknown>;
      if (typeof r.color !== 'string') return null;
      return {
        offset: clamp01(r.offset, index === 0 ? 0 : 1),
        color: r.color,
        opacity: clamp01(r.opacity, 1),
        swatchId: typeof r.swatchId === 'string' ? r.swatchId : undefined,
        midpoint:
          typeof r.midpoint === 'number' ? Math.min(0.99, Math.max(0.01, r.midpoint)) : undefined,
        tint: typeof r.tint === 'number' ? Math.min(100, Math.max(0, r.tint)) : undefined,
      } as GradientStop;
    })
    .filter((s): s is GradientStop => s !== null)
    .sort((a, b) => a.offset - b.offset)
    .slice(0, 64);
  while (stops.length < 2)
    stops.push({ offset: stops.length, color: stops.length ? '#ffffff' : '#000000', opacity: 1 });
  const vec = (raw.vector ?? null) as Record<string, unknown> | null;
  const focal = (raw.focal ?? null) as Record<string, unknown> | null;
  const ff = (raw.freeform ?? null) as Record<string, unknown> | null;
  const meshRaw = (raw.mesh ?? null) as Record<string, unknown> | null;
  const rows = Math.min(32, Math.max(1, Math.round(finiteOr(meshRaw?.rows, 2))));
  const cols = Math.min(32, Math.max(1, Math.round(finiteOr(meshRaw?.cols, 2))));
  const meshPoints: MeshPoint[] = [];
  if (meshRaw && Array.isArray(meshRaw.points)) {
    for (const [index, entry] of meshRaw.points.slice(0, rows * cols).entries()) {
      const base = point(entry, index);
      if (!base) continue;
      const r = entry as Record<string, unknown>;
      const handle = (h: unknown) => {
        const hr = (h ?? null) as Record<string, unknown> | null;
        return hr && typeof hr.x === 'number' && typeof hr.y === 'number'
          ? { x: hr.x, y: hr.y }
          : undefined;
      };
      meshPoints.push({ ...base, handleIn: handle(r.handleIn), handleOut: handle(r.handleOut) });
    }
  }
  return {
    type: 'gradient',
    gradientType: ['linear', 'radial', 'freeform', 'mesh'].includes(raw.gradientType as string)
      ? (raw.gradientType as GradientPaint['gradientType'])
      : 'linear',
    angle: finiteOr(raw.angle, 0),
    aspectRatio: Math.min(10, Math.max(0.05, finiteOr(raw.aspectRatio, 1))),
    stops,
    vector: vec
      ? {
          x1: finiteOr(vec.x1, 0),
          y1: finiteOr(vec.y1, 0.5),
          x2: finiteOr(vec.x2, 1),
          y2: finiteOr(vec.y2, 0.5),
        }
      : undefined,
    focal: focal ? { x: clamp01(focal.x, 0.5), y: clamp01(focal.y, 0.5) } : undefined,
    dither: raw.dither === true ? true : undefined,
    strokeMode: ['within', 'along', 'across'].includes(raw.strokeMode as string)
      ? (raw.strokeMode as GradientPaint['strokeMode'])
      : undefined,
    freeform: ff
      ? {
          mode: ff.mode === 'lines' ? 'lines' : 'points',
          spread: Math.min(100, Math.max(1, finiteOr(ff.spread, 50))),
          points: (Array.isArray(ff.points) ? ff.points : [])
            .map(point)
            .filter((p): p is FreeformPoint => p !== null)
            .slice(0, 128),
          lines: (Array.isArray(ff.lines) ? ff.lines : [])
            .map((line, li) => {
              const r = (line ?? {}) as Record<string, unknown>;
              return {
                id: typeof r.id === 'string' && r.id ? r.id : `ff-line-${li + 1}`,
                stops: (Array.isArray(r.stops) ? r.stops : [])
                  .map(point)
                  .filter((p): p is FreeformPoint => p !== null)
                  .slice(0, 64),
              };
            })
            .filter((line) => line.stops.length >= 2)
            .slice(0, 32),
        }
      : undefined,
    mesh: meshRaw ? { rows, cols, points: meshPoints } : undefined,
  };
}

export function normalizeAppearance(input: unknown): Appearance {
  const raw = (input ?? {}) as Record<string, unknown>;
  if (Array.isArray(raw.items)) {
    return {
      opacity: typeof raw.opacity === 'number' ? raw.opacity : 1,
      effects: Array.isArray(raw.effects) ? (raw.effects as LiveEffect[]) : undefined,
      blendMode: (raw.blendMode as BlendMode | undefined) ?? undefined,
      isolateBlending: raw.isolateBlending === true ? true : undefined,
      knockoutGroup: raw.knockoutGroup === true ? true : undefined,
      knockout: raw.knockout === true ? true : undefined,
      stackOrder: Array.isArray(raw.stackOrder)
        ? (raw.stackOrder as unknown[]).filter((id): id is string => typeof id === 'string')
        : undefined,
      graphicStyleId: typeof raw.graphicStyleId === 'string' ? raw.graphicStyleId : undefined,
      items: (raw.items as AppearanceItem[]).map((item) => ({
        ...item,
        paint: normalizePaint(item.paint),
        id: item.id ?? newId(item.kind),
        opacity: item.opacity ?? 1,
        blendMode: item.blendMode ?? 'normal',
        visible: item.visible ?? true,
        stroke: item.kind === 'stroke' ? { ...defaultStrokeStyle(), ...item.stroke } : undefined,
      })),
    };
  }
  // Slice-1 flat appearance { fill, stroke, strokeWidth, opacity }.
  const items: AppearanceItem[] = [];
  if (typeof raw.stroke === 'string') {
    items.push(
      strokeItem(
        solidPaint(raw.stroke),
        typeof raw.strokeWidth === 'number' ? raw.strokeWidth : 1.5,
      ),
    );
  }
  if (typeof raw.fill === 'string') items.push(fillItem(solidPaint(raw.fill)));
  return { items, opacity: typeof raw.opacity === 'number' ? raw.opacity : 1 };
}
export function shapeToSubpaths(node: Extract<VectorNode, { kind: 'shape' }>): Subpath[] {
  return liveShapeSubpaths(node);
}
export function nodeSubpaths(node: VectorNode): Subpath[] {
  if (node.kind === 'path') return node.subpaths;
  if (node.kind === 'shape') return shapeToSubpaths(node);
  if (node.kind === 'group') return node.children.flatMap((child) => nodeSubpaths(child));
  if (node.kind === 'symbol' || node.kind === 'image') {
    // Instance/placed-image box; evaluated artwork comes from evaluateDocument.
    return [
      {
        closed: true,
        anchors: [
          { point: { x: node.x, y: node.y } },
          { point: { x: node.x + node.width, y: node.y } },
          { point: { x: node.x + node.width, y: node.y + node.height } },
          { point: { x: node.x, y: node.y + node.height } },
        ],
      },
    ];
  }
  return (node.glyphSubpaths ?? []).map((sp) => ({
    closed: sp.closed,
    anchors: sp.anchors.map((a) => ({
      point: { x: node.x + a.point.x * node.fontSize, y: node.y - a.point.y * node.fontSize },
      inHandle: a.inHandle
        ? { x: node.x + a.inHandle.x * node.fontSize, y: node.y - a.inHandle.y * node.fontSize }
        : undefined,
      outHandle: a.outHandle
        ? { x: node.x + a.outHandle.x * node.fontSize, y: node.y - a.outHandle.y * node.fontSize }
        : undefined,
    })),
  }));
}
/** Flatten Bézier subpaths to polygons (adaptive-enough fixed subdivision). */
export function flattenSubpath(sp: Subpath, steps = 24): Vec[] {
  const pts: Vec[] = [];
  const n = sp.anchors.length;
  if (n === 0) return pts;
  const segments = sp.closed ? n : n - 1;
  for (let i = 0; i < segments; i++) {
    const a = sp.anchors[i];
    const b = sp.anchors[(i + 1) % n];
    if (a === undefined || b === undefined) continue;
    const c1 = a.outHandle ?? a.point;
    const c2 = b.inHandle ?? b.point;
    const start = i === 0 ? 0 : 1;
    for (let s = start; s <= steps; s++) {
      const t = s / steps;
      const u = 1 - t;
      pts.push({
        x: u ** 3 * a.point.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t ** 3 * b.point.x,
        y: u ** 3 * a.point.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t ** 3 * b.point.y,
      });
    }
  }
  const firstAnchor = sp.anchors[0];
  if (segments === 0 && firstAnchor) pts.push(firstAnchor.point);
  return pts;
}
export type BoundsMode = 'geometric' | 'preview';

/** Widest visible stroke on a node (preview bounds pad by half of it). */
export function widestStrokeWidth(node: VectorNode): number {
  const own = Math.max(
    0,
    ...node.appearance.items
      .filter((item) => item.kind === 'stroke' && item.visible)
      .map((item) => item.stroke?.weight ?? 0),
  );
  if (node.kind !== 'group') return own;
  return Math.max(own, ...node.children.filter((c) => c.visible).map(widestStrokeWidth));
}

export function nodeBounds(
  node: VectorNode,
  mode: BoundsMode = 'geometric',
): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const geometric = geometricNodeBounds(node);
  if (mode !== 'preview') return geometric;
  const pad = widestStrokeWidth(node) / 2;
  return {
    x: geometric.x - pad,
    y: geometric.y - pad,
    width: geometric.width + pad * 2,
    height: geometric.height + pad * 2,
  };
}

export function geometricNodeBounds(node: VectorNode): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  if (node.kind === 'text' && node.mode === 'area' && node.width && node.height) {
    return { x: node.x, y: node.y, width: node.width, height: node.height };
  }
  if (node.kind === 'symbol') {
    return { x: node.x, y: node.y, width: node.width, height: node.height };
  }
  if (node.kind === 'group') {
    const boxes = node.children.filter((c) => c.visible).map(geometricNodeBounds);
    if (boxes.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
    const x = Math.min(...boxes.map((b) => b.x));
    const y = Math.min(...boxes.map((b) => b.y));
    return {
      x,
      y,
      width: Math.max(...boxes.map((b) => b.x + b.width)) - x,
      height: Math.max(...boxes.map((b) => b.y + b.height)) - y,
    };
  }
  const pts = nodeSubpaths(node).flatMap((sp) => flattenSubpath(sp, 12));
  if (pts.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}
export function translateNode(node: VectorNode, dx: number, dy: number): VectorNode {
  if (node.kind === 'group') {
    return {
      ...node,
      children: node.children.map((child) => translateNode(child, dx, dy)),
      // Linked masks move with the artwork; unlinked masks stay put.
      opacityMask:
        node.opacityMask && node.opacityMask.linked
          ? {
              ...node.opacityMask,
              nodes: node.opacityMask.nodes.map((n) => translateNode(n, dx, dy)),
            }
          : node.opacityMask,
    };
  }
  if (node.kind === 'path') {
    const move = (v?: Vec) => (v ? { x: v.x + dx, y: v.y + dy } : undefined);
    return {
      ...node,
      subpaths: node.subpaths.map((sp) => ({
        closed: sp.closed,
        anchors: sp.anchors.map((a) => ({
          ...a,
          point: move(a.point) as Vec,
          inHandle: move(a.inHandle),
          outHandle: move(a.outHandle),
        })),
      })),
    };
  }
  return { ...node, x: node.x + dx, y: node.y + dy };
}
export function subpathToPathData(sp: Subpath): string {
  const n = sp.anchors.length;
  if (n === 0) return '';
  const firstAnchor = sp.anchors[0];
  if (!firstAnchor) return '';
  let d = `M ${fmt(firstAnchor.point)}`;
  const segments = sp.closed ? n : n - 1;
  for (let i = 0; i < segments; i++) {
    const a = sp.anchors[i];
    const b = sp.anchors[(i + 1) % n];
    if (a === undefined || b === undefined) continue;
    if (a.outHandle || b.inHandle) {
      d += ` C ${fmt(a.outHandle ?? a.point)} ${fmt(b.inHandle ?? b.point)} ${fmt(b.point)}`;
    } else {
      d += ` L ${fmt(b.point)}`;
    }
  }
  return sp.closed ? `${d} Z` : d;
}
export const fmt = (v: Vec) => `${round(v.x)} ${round(v.y)}`;
export const round = (n: number) => Math.round(n * 1000) / 1000;

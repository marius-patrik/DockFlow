/**
 * Illustrator scene model (docs/plans/illustrator-editor.md §2, slice 1).
 * Shared client/server: server owns geometry ops, client renders.
 * Coordinates are points, y-down, one shared canvas; artboards frame it.
 */
export interface Vec {
  x: number;
  y: number;
}
export interface Anchor {
  point: Vec;
  inHandle?: Vec;
  outHandle?: Vec;
  smooth?: boolean;
}
export interface Subpath {
  anchors: Anchor[];
  closed: boolean;
}
export interface Appearance {
  fill: string | null;
  stroke: string | null;
  strokeWidth: number;
  opacity: number;
}
export type VectorNode =
  | {
      kind: 'path';
      id: string;
      name: string;
      subpaths: Subpath[];
      appearance: Appearance;
      visible: boolean;
      locked: boolean;
    }
  | {
      kind: 'shape';
      id: string;
      name: string;
      shape: 'rect' | 'ellipse' | 'line' | 'polygon';
      x: number;
      y: number;
      width: number;
      height: number;
      sides?: number;
      appearance: Appearance;
      visible: boolean;
      locked: boolean;
    }
  | {
      kind: 'text';
      id: string;
      name: string;
      text: string;
      x: number;
      y: number;
      fontSize: number;
      /** Server-shaped glyph outlines (HarfBuzz), in em units scaled by fontSize. */
      glyphSubpaths?: Subpath[];
      appearance: Appearance;
      visible: boolean;
      locked: boolean;
    };
export interface Artboard {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface VectorDocument {
  version: 1;
  name: string;
  artboards: Artboard[];
  nodes: VectorNode[];
}
export const defaultAppearance = (): Appearance => ({
  fill: '#4f8ff7',
  stroke: '#1c1c1e',
  strokeWidth: 1.5,
  opacity: 1,
});
let counter = 0;
export function newId(prefix = 'node'): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
}
export function createDocument(name = 'Untitled artwork'): VectorDocument {
  return {
    version: 1,
    name,
    artboards: [{ id: newId('artboard'), name: 'Artboard 1', x: 0, y: 0, width: 800, height: 600 }],
    nodes: [],
  };
}
const KAPPA = 0.5522847498;
export function shapeToSubpaths(node: Extract<VectorNode, { kind: 'shape' }>): Subpath[] {
  const { x, y, width: w, height: h } = node;
  if (node.shape === 'line') {
    return [{ closed: false, anchors: [{ point: { x, y } }, { point: { x: x + w, y: y + h } }] }];
  }
  if (node.shape === 'rect') {
    return [
      {
        closed: true,
        anchors: [
          { point: { x, y } },
          { point: { x: x + w, y } },
          { point: { x: x + w, y: y + h } },
          { point: { x, y: y + h } },
        ],
      },
    ];
  }
  if (node.shape === 'polygon') {
    const sides = Math.max(3, node.sides ?? 6);
    const cx = x + w / 2;
    const cy = y + h / 2;
    return [
      {
        closed: true,
        anchors: Array.from({ length: sides }, (_, i) => {
          const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
          return { point: { x: cx + (w / 2) * Math.cos(a), y: cy + (h / 2) * Math.sin(a) } };
        }),
      },
    ];
  }
  const rx = w / 2;
  const ry = h / 2;
  const cx = x + rx;
  const cy = y + ry;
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
export function nodeSubpaths(node: VectorNode): Subpath[] {
  if (node.kind === 'path') return node.subpaths;
  if (node.kind === 'shape') return shapeToSubpaths(node);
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
  if (segments === 0) pts.push(sp.anchors[0].point);
  return pts;
}
export function nodeBounds(node: VectorNode): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const pts = nodeSubpaths(node).flatMap((sp) => flattenSubpath(sp, 12));
  if (pts.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}
export function translateNode(node: VectorNode, dx: number, dy: number): VectorNode {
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
  let d = `M ${fmt(sp.anchors[0].point)}`;
  const segments = sp.closed ? n : n - 1;
  for (let i = 0; i < segments; i++) {
    const a = sp.anchors[i];
    const b = sp.anchors[(i + 1) % n];
    if (a.outHandle || b.inHandle) {
      d += ` C ${fmt(a.outHandle ?? a.point)} ${fmt(b.inHandle ?? b.point)} ${fmt(b.point)}`;
    } else {
      d += ` L ${fmt(b.point)}`;
    }
  }
  return sp.closed ? `${d} Z` : d;
}
const fmt = (v: Vec) => `${round(v.x)} ${round(v.y)}`;
export const round = (n: number) => Math.round(n * 1000) / 1000;

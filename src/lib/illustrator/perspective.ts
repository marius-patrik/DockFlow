import {
  type DimensionSpec,
  defaultAppearance,
  fillItem,
  newId,
  nodeBounds,
  nodeSubpaths,
  type PerspectiveGrid,
  type Subpath,
  solidPaint,
  strokeItem,
  type Vec,
  type VectorNode,
} from './model';
import { ILLUSTRATOR_TEXT_FONT_SIZE } from './text';

/**
 * Perspective grid, measurement and dimension objects (parity §18).
 * Planes are homographies from unit-square plane coordinates to canvas
 * points derived from the vanishing points + horizon; attaching artwork
 * maps its geometry through the active plane. Dimension artwork is a
 * generated group regenerated from its spec, so it stays live/editable.
 */

export const PERSPECTIVE_PRESETS: Record<string, Partial<PerspectiveGrid>> = {
  'one-point': {
    type: 'one-point',
    vanishingLeft: { x: 400, y: 300 },
    vanishingRight: { x: 400, y: 300 },
    horizonY: 300,
  },
  'two-point': {
    type: 'two-point',
    vanishingLeft: { x: -400, y: 300 },
    vanishingRight: { x: 1200, y: 300 },
    horizonY: 300,
  },
  'three-point': {
    type: 'three-point',
    vanishingLeft: { x: -400, y: 300 },
    vanishingRight: { x: 1200, y: 300 },
    vanishingVertical: { x: 400, y: -900 },
    horizonY: 300,
  },
};

/** Corner quad of a perspective plane in canvas points. */
export function planeQuad(
  grid: PerspectiveGrid,
  plane: PerspectiveGrid['activePlane'],
  artboard: { x: number; y: number; width: number; height: number },
): [Vec, Vec, Vec, Vec] {
  const cx = artboard.x + artboard.width / 2;
  const bottom = artboard.y + artboard.height;
  const top = artboard.y;
  const horizon = grid.horizonY;
  const lerp = (a: Vec, b: Vec, t: number): Vec => ({
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  });
  if (plane === 'horizontal') {
    // Floor plane: near edge at artboard bottom, far edge on the horizon.
    return [
      { x: artboard.x, y: bottom },
      { x: artboard.x + artboard.width, y: bottom },
      lerp({ x: artboard.x + artboard.width, y: bottom }, grid.vanishingRight, 0.72),
      lerp({ x: artboard.x, y: bottom }, grid.vanishingLeft, 0.72),
    ];
  }
  const vp = plane === 'left' ? grid.vanishingLeft : grid.vanishingRight;
  const nearX = cx;
  const farT = 0.78;
  const nearTop = { x: nearX, y: top };
  const nearBottom = { x: nearX, y: bottom };
  const vertical = grid.type === 'three-point' ? grid.vanishingVertical : null;
  const farTop = vertical ? lerp(lerp(nearTop, vp, farT), vertical, 0.08) : lerp(nearTop, vp, farT);
  const farBottom = vertical
    ? lerp(lerp(nearBottom, vp, farT), vertical, -0.05)
    : lerp(nearBottom, vp, farT);
  void horizon;
  return plane === 'left'
    ? [farBottom, nearBottom, nearTop, farTop]
    : [nearBottom, farBottom, farTop, nearTop];
}

/** Bilinear map of unit-square plane coords (u,v) into a quad. */
export function planePoint(quad: [Vec, Vec, Vec, Vec], u: number, v: number): Vec {
  const [bl, br, tr, tl] = quad;
  const bottom = { x: bl.x + (br.x - bl.x) * u, y: bl.y + (br.y - bl.y) * u };
  const top = { x: tl.x + (tr.x - tl.x) * u, y: tl.y + (tr.y - tl.y) * u };
  return { x: bottom.x + (top.x - bottom.x) * v, y: bottom.y + (top.y - bottom.y) * v };
}

/** Grid line segments for rendering the perspective grid overlay. */
export function perspectiveGridLines(
  grid: PerspectiveGrid,
  artboard: { x: number; y: number; width: number; height: number },
): { plane: string; from: Vec; to: Vec }[] {
  const lines: { plane: string; from: Vec; to: Vec }[] = [];
  const steps = Math.max(2, Math.min(40, Math.round(artboard.width / Math.max(8, grid.spacing))));
  for (const plane of ['left', 'right', 'horizontal'] as const) {
    const quad = planeQuad(grid, plane, artboard);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      lines.push({ plane, from: planePoint(quad, t, 0), to: planePoint(quad, t, 1) });
      lines.push({ plane, from: planePoint(quad, 0, t), to: planePoint(quad, 1, t) });
    }
  }
  lines.push({
    plane: 'horizon',
    from: { x: artboard.x - artboard.width, y: grid.horizonY },
    to: { x: artboard.x + artboard.width * 2, y: grid.horizonY },
  });
  return lines;
}

/**
 * Attach artwork to a plane: node bounds map from the unit square, so the
 * object is re-projected as if drawn on that plane. Paths/shapes/text
 * outlines map point-wise; images/symbols become their projected box path
 * (release-with-perspective keeps the projected geometry).
 */
export function attachToPlane(
  node: VectorNode,
  grid: PerspectiveGrid,
  plane: PerspectiveGrid['activePlane'],
  artboard: { x: number; y: number; width: number; height: number },
): VectorNode {
  const quad = planeQuad(grid, plane, artboard);
  const bounds = nodeBounds(node);
  const map = (p: Vec): Vec => {
    const u = bounds.width === 0 ? 0.5 : (p.x - bounds.x) / bounds.width;
    const v = bounds.height === 0 ? 0.5 : 1 - (p.y - bounds.y) / bounds.height;
    // Keep the object's centre anchored: blend plane coords around centre.
    return planePoint(quad, 0.25 + u * 0.5, 0.25 + v * 0.5);
  };
  const subpaths: Subpath[] = nodeSubpaths(node).map((sp) => ({
    closed: sp.closed,
    anchors: sp.anchors.map((a) => ({
      point: map(a.point),
      inHandle: a.inHandle ? map(a.inHandle) : undefined,
      outHandle: a.outHandle ? map(a.outHandle) : undefined,
      smooth: a.smooth,
    })),
  }));
  return {
    kind: 'path',
    id: node.id,
    name: `${node.name} (perspective ${plane})`,
    subpaths,
    appearance: node.appearance,
    visible: node.visible,
    locked: node.locked,
  };
}

export interface Measurement {
  distance: number;
  dx: number;
  dy: number;
  angleDeg: number;
  width: number;
  height: number;
}

export function measurePoints(p1: Vec, p2: Vec): Measurement {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  return {
    distance: Math.hypot(dx, dy),
    dx,
    dy,
    angleDeg: (Math.atan2(-dy, dx) * 180) / Math.PI,
    width: Math.abs(dx),
    height: Math.abs(dy),
  };
}

export const UNIT_TO_PT: Record<DimensionSpec['units'], number> = {
  pt: 1,
  px: 0.75,
  mm: 72 / 25.4,
  cm: 72 / 2.54,
  in: 72,
};

export function formatMeasure(
  pt: number,
  units: DimensionSpec['units'],
  precision: number,
): string {
  return `${(pt / UNIT_TO_PT[units]).toFixed(Math.max(0, Math.min(6, precision)))} ${units}`;
}

const lineNode = (name: string, pts: Vec[], color = '#1971c2', weight = 0.75): VectorNode => ({
  kind: 'path',
  id: newId('dim'),
  name,
  subpaths: [{ closed: false, anchors: pts.map((point) => ({ point })) }],
  appearance: { items: [strokeItem(solidPaint(color), weight)], opacity: 1 },
  visible: true,
  locked: false,
});

const arrowNode = (tip: Vec, angleRad: number, size = 7): VectorNode => {
  const left = {
    x: tip.x - size * Math.cos(angleRad - 0.42),
    y: tip.y - size * Math.sin(angleRad - 0.42),
  };
  const right = {
    x: tip.x - size * Math.cos(angleRad + 0.42),
    y: tip.y - size * Math.sin(angleRad + 0.42),
  };
  return {
    kind: 'path',
    id: newId('dim-arrow'),
    name: 'Dimension arrow',
    subpaths: [{ closed: true, anchors: [{ point: tip }, { point: left }, { point: right }] }],
    appearance: { items: [fillItem(solidPaint('#1971c2'))], opacity: 1 },
    visible: true,
    locked: false,
  };
};

const textNode = (text: string, at: Vec): VectorNode => ({
  kind: 'text',
  id: newId('dim-text'),
  name: `Dimension ${text}`,
  text,
  x: at.x,
  y: at.y,
  fontSize: ILLUSTRATOR_TEXT_FONT_SIZE.dimensionLabel,
  appearance: { items: [fillItem(solidPaint('#1971c2'))], opacity: 1 },
  visible: true,
  locked: false,
});

/** Regenerate the artwork group for a dimension spec (live object). */
export function dimensionArtwork(spec: DimensionSpec): VectorNode {
  const children: VectorNode[] = [];
  const { p1, p2 } = spec;
  if (spec.kind === 'linear') {
    const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
    const normal = { x: -Math.sin(angle), y: Math.cos(angle) };
    const off = (p: Vec): Vec => ({
      x: p.x + normal.x * spec.offset,
      y: p.y + normal.y * spec.offset,
    });
    const a = off(p1);
    const b = off(p2);
    children.push(lineNode('Extension', [p1, { x: a.x + normal.x * 6, y: a.y + normal.y * 6 }]));
    children.push(lineNode('Extension', [p2, { x: b.x + normal.x * 6, y: b.y + normal.y * 6 }]));
    children.push(lineNode('Dimension line', [a, b]));
    children.push(arrowNode(a, angle + Math.PI));
    children.push(arrowNode(b, angle));
    const label =
      spec.textOverride ??
      formatMeasure(Math.hypot(p2.x - p1.x, p2.y - p1.y), spec.units, spec.precision);
    children.push(textNode(label, { x: (a.x + b.x) / 2 - 14, y: (a.y + b.y) / 2 - 4 }));
  } else if (spec.kind === 'angular') {
    const center = spec.center ?? p1;
    const r = Math.max(10, spec.offset);
    const a1 = Math.atan2(p1.y - center.y, p1.x - center.x);
    const a2 = Math.atan2(p2.y - center.y, p2.x - center.x);
    let sweep = a2 - a1;
    while (sweep > Math.PI) sweep -= Math.PI * 2;
    while (sweep < -Math.PI) sweep += Math.PI * 2;
    const arc: Vec[] = [];
    const steps = Math.max(8, Math.round(Math.abs(sweep) / 0.08));
    for (let i = 0; i <= steps; i++) {
      const a = a1 + (sweep * i) / steps;
      arc.push({ x: center.x + r * Math.cos(a), y: center.y + r * Math.sin(a) });
    }
    children.push(lineNode('Angle arm', [center, p1]));
    children.push(lineNode('Angle arm', [center, p2]));
    children.push(lineNode('Angle arc', arc));
    children.push(
      arrowNode(arc[arc.length - 1] ?? center, a2 + (sweep >= 0 ? Math.PI / 2 : -Math.PI / 2)),
    );
    const mid = a1 + sweep / 2;
    const label =
      spec.textOverride ?? `${((Math.abs(sweep) * 180) / Math.PI).toFixed(spec.precision)}°`;
    children.push(
      textNode(label, {
        x: center.x + (r + 12) * Math.cos(mid) - 10,
        y: center.y + (r + 12) * Math.sin(mid),
      }),
    );
  } else {
    const center = spec.center ?? p1;
    const radius = Math.hypot(p2.x - center.x, p2.y - center.y);
    const angle = Math.atan2(p2.y - center.y, p2.x - center.x);
    children.push(lineNode('Radius line', [center, p2]));
    children.push(arrowNode(p2, angle));
    const label = spec.textOverride ?? `R ${formatMeasure(radius, spec.units, spec.precision)}`;
    children.push(
      textNode(label, {
        x: (center.x + p2.x) / 2 - 12,
        y: (center.y + p2.y) / 2 - 5,
      }),
    );
  }
  const appearance = defaultAppearance();
  appearance.items = [];
  return {
    kind: 'group',
    id: spec.nodeId,
    name: `Dimension (${spec.kind})`,
    children,
    appearance,
    visible: true,
    locked: false,
  };
}

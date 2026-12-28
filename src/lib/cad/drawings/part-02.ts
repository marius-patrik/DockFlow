/** Part 2 of 5 — split from ../drawings.ts; entry re-exports all parts. */
import type { CadDesign, CadDrawing, CadDrawingView, CadRecomputeResult } from '../../cad-types';
import type {
  DrawingEdge,
  DrawingPrimitive,
  Segment,
  Triangle,
  Vec2,
  Vec3,
  ViewBasis,
} from './part-01';
import { add, clipSegmentToRect, dot, project, scale3, sub } from './part-01';

/** Remove the broken interval and shift the far side toward the near. */
export function applyBreak(segments: Segment[], view: CadDrawingView): Segment[] {
  if (!view.break) return segments;
  const { axis, fromMm, toMm } = view.break;
  const gap = view.break.gapMm ?? 4;
  const shift = toMm - fromMm - gap;
  const index = axis === 'horizontal' ? 0 : 1;
  const out: Segment[] = [];
  for (const segment of segments) {
    const lo = Math.min(segment.a[index], segment.b[index]);
    const hi = Math.max(segment.a[index], segment.b[index]);
    const pieces: Segment[] = [];
    if (lo < fromMm) {
      const clipped =
        index === 0
          ? clipSegmentToRect(segment, [-1e9, -1e9], [fromMm, 1e9])
          : clipSegmentToRect(segment, [-1e9, -1e9], [1e9, fromMm]);
      if (clipped) pieces.push(clipped);
    }
    if (hi > toMm) {
      const clipped =
        index === 0
          ? clipSegmentToRect(segment, [toMm, -1e9], [1e9, 1e9])
          : clipSegmentToRect(segment, [-1e9, toMm], [1e9, 1e9]);
      if (clipped) {
        const shifted: Segment = {
          ...clipped,
          a: [...clipped.a] as Vec2,
          b: [...clipped.b] as Vec2,
        };
        shifted.a[index] -= shift;
        shifted.b[index] -= shift;
        pieces.push(shifted);
      }
    }
    out.push(...pieces);
  }
  return out;
}

export function clipPolygonToPlane(
  points: Vec3[],
  normal: Vec3,
  offset: number,
  keepBelow: boolean,
): Vec3[] {
  const out: Vec3[] = [];
  const distance = (p: Vec3) => dot(p, normal) - offset;
  for (let i = 0; i < points.length; i++) {
    const current = points[i]!;
    const next = points[(i + 1) % points.length]!;
    const dc = distance(current);
    const dn = distance(next);
    const inside = (d: number) => (keepBelow ? d <= 1e-9 : d >= -1e-9);
    if (inside(dc)) out.push(current);
    if (inside(dc) !== inside(dn)) {
      const t = dc / (dc - dn);
      out.push(add(current, scale3(sub(next, current), t)));
    }
  }
  return out;
}

export interface ViewTransform {
  basis: ViewBasis;
  centre: Vec2;
  position: Vec2;
  scale: number;
  toSheet: (xy: Vec2) => Vec2;
  projectToSheet: (point: Vec3) => Vec2;
}

export function viewTransform(
  view: CadDrawingView,
  basis: ViewBasis,
  bbox: CadRecomputeResult['mass']['bbox'],
): ViewTransform {
  const centreModel: Vec3 = [
    (bbox.min[0] + bbox.max[0]) / 2,
    (bbox.min[1] + bbox.max[1]) / 2,
    (bbox.min[2] + bbox.max[2]) / 2,
  ];
  const centre = project(centreModel, basis).xy;
  const toSheet = (xy: Vec2): Vec2 => [
    view.position[0] + (xy[0] - centre[0]) * view.scale,
    view.position[1] + (xy[1] - centre[1]) * view.scale,
  ];
  return {
    basis,
    centre,
    position: view.position,
    scale: view.scale,
    toSheet,
    projectToSheet: (point) => toSheet(project(point, basis).xy),
  };
}

export const EDGE_LAYERS: Record<
  DrawingEdge['cls'],
  { layer: string; dash?: string; widthMm?: number }
> = {
  visible: { layer: 'VISIBLE', widthMm: 0.5 },
  hidden: { layer: 'HIDDEN', dash: '4 2', widthMm: 0.25 },
  tangent: { layer: 'TANGENT', dash: '8 2 2 2', widthMm: 0.18 },
  section: { layer: 'SECTION', widthMm: 0.7 },
  centre: { layer: 'CENTRE', dash: '12 3 3 3', widthMm: 0.18 },
  sketch: { layer: 'SKETCH', dash: '2 2', widthMm: 0.18 },
  cosmetic: { layer: 'COSMETIC', dash: '6 2', widthMm: 0.18 },
};

export function segmentPrimitive(segment: Segment, transform: ViewTransform): DrawingPrimitive {
  const style = EDGE_LAYERS[segment.cls];
  return {
    kind: 'line',
    layer: style.layer,
    a: transform.toSheet(segment.a),
    b: transform.toSheet(segment.b),
    dash: style.dash,
    widthMm: style.widthMm,
  };
}

export interface ViewContext {
  design: CadDesign;
  drawing: CadDrawing;
  result: CadRecomputeResult;
  triangles: Triangle[];
  warnings: string[];
  properties: Record<string, string>;
}

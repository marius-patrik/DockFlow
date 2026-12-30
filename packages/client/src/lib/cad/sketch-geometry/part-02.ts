import type { SketchPoint } from './part-01';

export interface SnapCandidate {
  kind: 'endpoint' | 'midpoint' | 'centre' | 'intersection' | 'grid' | 'angle';
  point: SketchPoint;
  distance: number;
  entity?: number;
}

export const CAD_SKETCH_BUILDERS = [
  'line-chain',
  'rectangle-corner',
  'rectangle-centre',
  'rectangle-three-point',
  'circle-centre-diameter',
  'circle-two-point',
  'circle-three-point',
  'arc-three-point',
  'arc-centre-point',
  'arc-tangent',
  'ellipse',
  'polygon-circumscribed',
  'polygon-inscribed',
  'polygon-edge',
  'slot-centre-to-centre',
  'slot-overall',
  'slot-centre-point',
  'slot-three-point-arc',
  'spline-control',
  'spline-fit',
  'conic',
] as const;

export const CAD_SKETCH_TRANSFORMS = [
  'mirror',
  'circular-pattern',
  'rectangular-pattern',
  'offset',
  'scale',
  'move-copy',
  'rotate',
  'trim-extend',
  'break',
  'fillet-corner',
  'chamfer-corner',
] as const;

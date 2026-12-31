import type { LiveShape, VectorNode } from './model';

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

export const KAPPA = 0.5522847498;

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

export const KIND_SHAPE: Partial<Record<PrimitiveKind, ShapeNode['shape']>> = {
  rectangle: 'rect',
  'rounded-rectangle': 'rect',
  ellipse: 'ellipse',
  polygon: 'polygon',
  star: 'polygon',
  line: 'line',
};
export { constrainAngle } from './constrain-angle';
export { liveShapeSubpaths } from './live-shape-subpaths';
export { normalizeLiveShape } from './normalize-live-shape';
export { transformLiveShape } from './transform-live-shape';

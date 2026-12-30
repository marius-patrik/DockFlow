import type { Vec, VectorNode } from '../model';

export interface MaskShape {
  points: Vec[];
  /** 0..1 luminance of the mask artwork fill. */
  luminance: number;
  opacity: number;
}

export interface EvaluatedNode {
  node: Exclude<VectorNode, { kind: 'group' } | { kind: 'symbol' }>;
  /** Clipping polygons (even-odd); absent = unclipped. */
  clipPolygons?: Vec[][] | undefined;
  maskShapes?: MaskShape[] | undefined;
  maskInvert?: boolean | undefined;
  maskClip?: boolean | undefined;
}

export interface Context {
  opacity: number;
  clipPolygons?: Vec[][] | undefined;
  maskShapes?: MaskShape[] | undefined;
  maskInvert?: boolean | undefined;
  maskClip?: boolean | undefined;
}

export type LeafNode = Exclude<VectorNode, { kind: 'group' } | { kind: 'symbol' }>;

export type GroupNodeT = Extract<VectorNode, { kind: 'group' }>;

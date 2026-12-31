import type { Vec } from '../model';

export interface DrawingOptions {
  /** Pencil/Blob fidelity 0 (smooth) .. 100 (accurate). */
  fidelity: number;
  /** Pencil/Blob smoothness 0 .. 100. */
  smoothness: number;
  pencilFillNew: boolean;
  pencilKeepSelected: boolean;
  pencilEditSelected: boolean;
  /** Edit-selected range in points. */
  pencilEditRange: number;
  smoothFidelity: number;
  smoothPrecision: number;
  /** Brush diameter in points (Smooth/Path Eraser/Join/Blob/Eraser). */
  brushSize: number;
  brushAngle: number;
  /** Nib roundness 0..100 (100 = circular). */
  brushRoundness: number;
  pressureVariation: number;
  rubberBand: boolean;
  preciseCursor: boolean;
  constrainAngle: number;
  snapToPoint: boolean;
  snapToGlyph: boolean;
  snapToIntersection: boolean;
  snapToTangent: boolean;
  /** Pencil stroke width follows stylus pressure (variable-width profile). */
  pencilPressureWidth: boolean;
  smartGuides: boolean;
}

export interface PenAnchorInput {
  point: Vec;
  /** Drag vector from the anchor; absent/short = corner anchor. */
  handle?: Vec | undefined;
  /** Alt while dragging: break handle symmetry (corner with one handle). */
  breakHandles?: boolean | undefined;
}

export interface AnchorHit {
  subpathIndex: number;
  anchorIndex: number;
  point: Vec;
  distance: number;
}

export interface SegmentHit {
  subpathIndex: number;
  segmentIndex: number;
  t: number;
  point: Vec;
  distance: number;
}

export type CurvatureEdit =
  | { action: 'move'; anchorIndex: number; to: Vec }
  | { action: 'add'; point: Vec }
  | { action: 'remove'; anchorIndex: number }
  | { action: 'corner'; anchorIndex: number };

import type { SnapResult } from './drawing';
import type { Subpath, Vec, WidthPoint } from './model';

export interface Segment {
  a: Vec;
  b: Vec;
  nodeName: string;
  /** Flattened-curve segment index within its subpath (adjacency). */
  chain: number;
  index: number;
  chainLength: number;
}

export interface PathIntersection {
  point: Vec;
  label: string;
}

export interface TangentHint {
  /** Anchor the tangent passes through. */
  anchor: Vec;
  /** Unit tangent direction. */
  direction: Vec;
  label: string;
}

export type SnapKind = SnapResult['snappedTo'] | 'intersection' | 'tangent';

export interface CompleteSnapResult {
  point: Vec;
  snappedTo: SnapKind;
}

export type StrokePreviewKind = 'pencil' | 'paintbrush' | 'blob' | 'eraser';

export interface StrokePreview {
  /** Closed outline subpaths to fill with the current paint. */
  outlines: Subpath[];
  /** Centreline the finished path will carry (pencil/paintbrush). */
  centreline: Subpath | null;
  widthPoints: WidthPoint[];
}

export type FreeTransformHandle =
  | 'nw'
  | 'n'
  | 'ne'
  | 'e'
  | 'se'
  | 's'
  | 'sw'
  | 'w'
  | 'rotate-nw'
  | 'rotate-ne'
  | 'rotate-se'
  | 'rotate-sw';

export interface FreeTransformModifiers {
  shift?: boolean | undefined;
  alt?: boolean | undefined;
  ctrl?: boolean | undefined;
}

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

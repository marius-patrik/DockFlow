/**
 * Drawing-tools completion engine (.agents/plans/illustrator-editor.md
 * slice 16, parity §3 remainder): intersection + tangent Smart
 * Guides, snap to intersection/tangent for every discrete-point
 * drawing tool, Pencil stylus pressure width (variable-width profile
 * + exact outline), exact in-progress stroke preview geometry (the
 * same outline the finished stroke commits), and the Free Transform
 * tool maths (scale / rotate / shear / distort / perspective from
 * bounding-box handles). Pure shared client/server; coordinates are
 * points, y-down. No profile special cases.
 */
import {
  blobOutline,
  type DrawingOptions,
  normalizeDrawingOptions,
  pencilSubpath,
  type SmartGuide,
  type SnapResult,
  type StylusSample,
  smartGuides,
  snapDrawingPoint,
} from './drawing';
import {
  flattenSubpath,
  nodeBounds,
  nodeSubpaths,
  type Subpath,
  type Vec,
  type VectorDocument,
  type WidthPoint,
} from './model';
import {
  identityMatrix,
  type Matrix,
  multiplyMatrix,
  rotateMatrix,
  scaleMatrix,
  shearMatrix,
  transformNode,
  translateMatrix,
} from './path-ops';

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

import type { Rect } from './artboard-view';
import type { Vec, VectorDocument } from './model';

export interface TransformSpec {
  dx: number;
  dy: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
  shear: number;
  copy: boolean;
}

export type BoundsHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export interface SnapResult {
  point: Vec;
  kind: 'anchor' | 'centre' | 'intersection' | 'path' | 'tangent';
  nodeId: string;
}

export interface SelectionHighlight {
  nodeId: string;
  bounds: Rect;
  anchors: {
    point: Vec;
    selected: boolean;
    inHandle?: Vec | undefined;
    outHandle?: Vec | undefined;
  }[];
  segments: { a: Vec; b: Vec }[];
}

export interface HistoryEntry {
  label: string;
  document: VectorDocument;
}

export interface HistoryState {
  past: HistoryEntry[];
  future: HistoryEntry[];
  limit: number;
}

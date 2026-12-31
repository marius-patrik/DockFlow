import type { LayerDef, VectorNode } from './model';

export interface FlatNode {
  node: VectorNode;
  /** Ancestor group ids, outermost first (empty = top level). */
  ancestors: string[];
  /** Effective selectable state (own + ancestor + layer visible/locked). */
  selectable: boolean;
}

export type SameCriterion =
  | 'appearance'
  | 'appearance-attribute'
  | 'blending-mode'
  | 'fill-and-stroke'
  | 'fill-colour'
  | 'opacity'
  | 'stroke-colour'
  | 'stroke-weight'
  | 'graphic-style'
  | 'shape'
  | 'symbol-instance'
  | 'link-block-series';

export type ObjectCriterion =
  | 'all-text'
  | 'point-text'
  | 'area-text'
  | 'brushes'
  | 'clipping-masks'
  | 'stray-points'
  | 'direction-handles';

export interface AnchorRef {
  nodeId: string;
  subpath: number;
  anchor: number;
}

export interface MagicWandOptions {
  fillColour: boolean;
  strokeColour: boolean;
  strokeWeight: boolean;
  opacity: boolean;
  blendingMode: boolean;
  /** Colour tolerance 0..255 per channel distance; weight/opacity tolerance. */
  tolerance: number;
}

export interface ClipboardPayload {
  nodes: VectorNode[];
  layers: LayerDef[];
}

export type PasteMode = 'front' | 'back' | 'in-place' | 'offset';

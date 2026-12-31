import type { Rect } from './artboard-view';
import type { Vec } from './model';
import type { AnchorRef } from './selection';
import type { BoundsHandle } from './selection-transform';

export type DirectHitKind = 'anchor' | 'handle-in' | 'handle-out' | 'segment';

export interface DirectHit {
  kind: DirectHitKind;
  /** Anchor the hit belongs to; for a segment, its start anchor. */
  ref: AnchorRef;
  point: Vec;
  distance: number;
}

export interface SelectionOverlay {
  bounds: Rect | null;
  handles: { handle: BoundsHandle; point: Vec }[];
  /** Rotate cursor zones just outside each bounding-box corner. */
  rotateZones: { corner: BoundsHandle; point: Vec }[];
  anchors: {
    ref: AnchorRef;
    point: Vec;
    /** Filled when selected, hollow when not (Illustrator states). */
    selected: boolean;
    inHandle?: Vec | undefined;
    outHandle?: Vec | undefined;
  }[];
  /** Direction-handle lines, shown for selected anchors. */
  handleLines: { anchor: Vec; handle: Vec }[];
  segments: { a: Vec; b: Vec; highlighted: boolean; bothEnds: boolean }[];
}
export { selectionBoundsOf } from './selection-bounds-of';

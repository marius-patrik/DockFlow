import type { Vec } from '../model';

export interface StylusSample {
  pressure?: number | undefined;
  tiltX?: number | undefined;
  tiltY?: number | undefined;
  rotation?: number | undefined;
}

export type DrawingMode = 'normal' | 'behind' | 'inside';

export interface SnapResult {
  point: Vec;
  snappedTo: 'anchor' | 'grid' | 'pixel' | 'glyph' | null;
}

export interface SmartGuide {
  orientation: 'horizontal' | 'vertical';
  position: number;
  kind: 'edge' | 'centre' | 'anchor' | 'intersection' | 'tangent';
  label: string;
  /** Diagonal guides (intersection/tangent) carry explicit endpoints. */
  from?: Vec;
  to?: Vec;
  point?: Vec;
}

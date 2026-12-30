import type { MeasurementUnit } from './customisation';

export interface CanvasViewport {
  width: number;
  height: number;
}

export interface CanvasPoint {
  x: number;
  y: number;
}

export interface WheelInput {
  deltaX: number;
  deltaY: number;
  /** WheelEvent.deltaMode: 0 px, 1 lines, 2 pages. */
  deltaMode: number;
  /** Trackpad pinch arrives as ctrl+wheel. */
  ctrlKey: boolean;
  metaKey: boolean;
  anchorPx: CanvasPoint;
  viewport: CanvasViewport;
}

export const MM_PER_UNIT: Record<MeasurementUnit, number> = { mm: 1, mil: 0.0254, inch: 25.4 };

export interface GridLine {
  /** Sheet coordinate in mm. */
  at: number;
  /** Every 5th line is major. */
  major: boolean;
}

export interface VisibleGrid {
  /** Effective step in mm after density doubling. */
  stepMm: number;
  xs: GridLine[];
  ys: GridLine[];
}

export const MAX_GRID_LINES = 400;

export interface CursorGeometry {
  /** Screen-space segments to stroke; empty for the native arrow. */
  segments: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  /** Screen-space dot radius in px, 0 when no dot. */
  dotRadius: number;
  /** True when the native cursor hides in favour of the overlay. */
  hideNative: boolean;
}

export interface RulerTick {
  /** Sheet coordinate in mm. */
  at: number;
  /** Screen position along the ruler axis in px. */
  px: number;
  major: boolean;
  /** Label for major ticks (sheet mm, trimmed). */
  label: string;
}

export interface CoordinateReadout {
  absolute: CanvasPoint;
  relativeOrigin: CanvasPoint;
  relative: CanvasPoint;
  distanceMm: number;
}

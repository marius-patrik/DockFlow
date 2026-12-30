/**
 * KiCad schematic canvas engine (slice 42, parity §2 canvas and
 * navigation): pan / zoom-to-cursor / pinch view transforms, grid
 * spacing (mil/mm/inch) with viewport-clipped dot/line positions, grid
 * snap with the Alt override, cursor overlay geometry (small cross /
 * full-sheet lines / dot), ruler ticks and the absolute + relative
 * coordinate readout. Pure; the panel echoes it for latency and the
 * `kicad.schematicCanvas.*` procedures expose it server-side (auto-MCP).
 */
import type { CursorStyle, MeasurementUnit, WheelAction } from './customisation';
import { clampScale, type SchematicView } from './schematic-editor';

export type { SchematicView };

export interface CanvasViewport {
  width: number;
  height: number;
}

export interface CanvasPoint {
  x: number;
  y: number;
}

const finite = (value: number, fallback = 0) => (Number.isFinite(value) ? value : fallback);

export function screenToSheet(view: SchematicView, screen: CanvasPoint): CanvasPoint {
  const scale = clampScale(view.scale);
  return { x: (screen.x - view.x) / scale, y: (screen.y - view.y) / scale };
}

export function sheetToScreen(view: SchematicView, sheet: CanvasPoint): CanvasPoint {
  const scale = clampScale(view.scale);
  return { x: view.x + sheet.x * scale, y: view.y + sheet.y * scale };
}

/** 100% = 1 mm at 96/25.4 px, matching the zoom-preset actual size. */
export function zoomPercent(view: SchematicView): number {
  return (clampScale(view.scale) / (96 / 25.4)) * 100;
}

export function panView(view: SchematicView, dxPx: number, dyPx: number): SchematicView {
  return { ...view, x: view.x + finite(dxPx), y: view.y + finite(dyPx) };
}

/**
 * Zoom keeping the sheet point under `anchorPx` (cursor / pinch
 * midpoint, canvas-relative px) exactly under the anchor.
 */
export function zoomAtPoint(
  view: SchematicView,
  anchorPx: CanvasPoint,
  factor: number,
): SchematicView {
  const scale = clampScale(view.scale * (Number.isFinite(factor) && factor > 0 ? factor : 1));
  const sheet = screenToSheet(view, anchorPx);
  return { scale, x: anchorPx.x - sheet.x * scale, y: anchorPx.y - sheet.y * scale };
}

/**
 * Two-finger gesture in one transform: zoom by the finger-distance
 * ratio anchored at the new midpoint, plus pan by the midpoint travel.
 */
export function pinchView(
  view: SchematicView,
  previousMidPx: CanvasPoint,
  nextMidPx: CanvasPoint,
  distanceRatio: number,
): SchematicView {
  const panned = panView(view, nextMidPx.x - previousMidPx.x, nextMidPx.y - previousMidPx.y);
  return zoomAtPoint(panned, nextMidPx, distanceRatio);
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

/**
 * Wheel handling: ctrl/meta wheel (trackpad pinch) always zooms to the
 * cursor; a plain wheel follows the wheel-action preference — zoom to
 * cursor, or scroll-pan (shift swaps axes for horizontal scrolling).
 */
export function wheelView(
  view: SchematicView,
  input: WheelInput,
  action: WheelAction,
  shiftKey = false,
): SchematicView {
  const unit =
    input.deltaMode === 1 ? 16 : input.deltaMode === 2 ? Math.max(1, input.viewport.height) : 1;
  const deltaX = finite(input.deltaX) * unit;
  const deltaY = finite(input.deltaY) * unit;
  if (input.ctrlKey || input.metaKey || action === 'zoom') {
    const delta = deltaY !== 0 ? deltaY : deltaX;
    // Exponential so trackpad micro-deltas and notched wheels both feel
    // proportional; one 100px notch ≈ ×1.22.
    return zoomAtPoint(view, input.anchorPx, Math.exp(-delta * 0.002));
  }
  return shiftKey && deltaX === 0 ? panView(view, -deltaY, 0) : panView(view, -deltaX, -deltaY);
}

/* ------------------------------------------------------------------ */
/* Grid                                                                */
/* ------------------------------------------------------------------ */

const MM_PER_UNIT: Record<MeasurementUnit, number> = { mm: 1, mil: 0.0254, inch: 25.4 };

export function gridStepMm(spacing: number, unit: MeasurementUnit): number {
  const mm = finite(spacing) * MM_PER_UNIT[unit];
  return Math.min(25.4, Math.max(0.01, mm > 0 ? mm : 1.27));
}

export function gridSpacingInUnit(spacingMm: number, unit: MeasurementUnit): number {
  return finite(spacingMm, 1.27) / MM_PER_UNIT[unit];
}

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

const MAX_GRID_LINES = 400;

/**
 * Viewport-clipped grid positions for dots or lines rendering. The
 * step doubles until lines sit at least 4 px apart, so zooming out
 * never floods the canvas; positions stay on exact multiples of the
 * configured spacing.
 */
export function visibleGrid(
  view: SchematicView,
  viewport: CanvasViewport,
  spacingMm: number,
): VisibleGrid {
  const scale = clampScale(view.scale);
  let stepMm = gridStepMm(spacingMm, 'mm');
  while (stepMm * scale < 4 && stepMm < 25.4 * 64) stepMm *= 2;
  const topLeft = screenToSheet(view, { x: 0, y: 0 });
  const bottomRight = screenToSheet(view, { x: viewport.width, y: viewport.height });
  const lines = (min: number, max: number): GridLine[] => {
    const first = Math.ceil(min / stepMm);
    const last = Math.floor(max / stepMm);
    const out: GridLine[] = [];
    for (let index = first; index <= last && out.length < MAX_GRID_LINES; index += 1) {
      out.push({ at: index * stepMm, major: index % 5 === 0 });
    }
    return out;
  };
  return { stepMm, xs: lines(topLeft.x, bottomRight.x), ys: lines(topLeft.y, bottomRight.y) };
}

/**
 * Grid snap for placement, wire endpoints and dragging. Holding Alt
 * (the KiCad snap-override modifier) returns the raw point.
 */
export function snapSheetPoint(
  point: CanvasPoint,
  spacingMm: number,
  enabled: boolean,
  override = false,
): CanvasPoint {
  if (!enabled || override || !(spacingMm > 0)) return { x: finite(point.x), y: finite(point.y) };
  return {
    x: Math.round(point.x / spacingMm) * spacingMm,
    y: Math.round(point.y / spacingMm) * spacingMm,
  };
}

/* ------------------------------------------------------------------ */
/* Cursor                                                              */
/* ------------------------------------------------------------------ */

export interface CursorGeometry {
  /** Screen-space segments to stroke; empty for the native arrow. */
  segments: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  /** Screen-space dot radius in px, 0 when no dot. */
  dotRadius: number;
  /** True when the native cursor hides in favour of the overlay. */
  hideNative: boolean;
}

export function cursorGeometry(
  style: CursorStyle,
  sheetPoint: CanvasPoint,
  view: SchematicView,
  viewport: CanvasViewport,
): CursorGeometry {
  const at = sheetToScreen(view, sheetPoint);
  if (style === 'arrow') return { segments: [], dotRadius: 0, hideNative: false };
  if (style === 'dot') return { segments: [], dotRadius: 3, hideNative: true };
  if (style === 'full-crosshair') {
    return {
      segments: [
        { x1: 0, y1: at.y, x2: viewport.width, y2: at.y },
        { x1: at.x, y1: 0, x2: at.x, y2: viewport.height },
      ],
      dotRadius: 0,
      hideNative: true,
    };
  }
  const arm = 10;
  const gap = 3;
  return {
    segments: [
      { x1: at.x - arm, y1: at.y, x2: at.x - gap, y2: at.y },
      { x1: at.x + gap, y1: at.y, x2: at.x + arm, y2: at.y },
      { x1: at.x, y1: at.y - arm, x2: at.x, y2: at.y - gap },
      { x1: at.x, y1: at.y + gap, x2: at.x, y2: at.y + arm },
    ],
    dotRadius: 0,
    hideNative: true,
  };
}

/* ------------------------------------------------------------------ */
/* Rulers + readout                                                    */
/* ------------------------------------------------------------------ */

export interface RulerTick {
  /** Sheet coordinate in mm. */
  at: number;
  /** Screen position along the ruler axis in px. */
  px: number;
  major: boolean;
  /** Label for major ticks (sheet mm, trimmed). */
  label: string;
}

const niceStep = (rawMm: number): number => {
  const power = 10 ** Math.floor(Math.log10(Math.max(rawMm, 1e-6)));
  for (const multiple of [1, 2, 5, 10]) {
    if (multiple * power >= rawMm) return multiple * power;
  }
  return 10 * power;
};

/**
 * Ruler ticks for one axis: major ticks at a nice 1/2/5 step roughly
 * every 64 px with labels, four minor ticks between majors.
 */
export function rulerTicks(
  view: SchematicView,
  viewport: CanvasViewport,
  axis: 'x' | 'y',
): RulerTick[] {
  const scale = clampScale(view.scale);
  const lengthPx = axis === 'x' ? viewport.width : viewport.height;
  const offset = axis === 'x' ? view.x : view.y;
  const majorStep = niceStep(64 / scale);
  const minorStep = majorStep / 5;
  const min = -offset / scale;
  const max = (lengthPx - offset) / scale;
  const ticks: RulerTick[] = [];
  const first = Math.ceil(min / minorStep);
  const last = Math.floor(max / minorStep);
  for (let index = first; index <= last && ticks.length < 600; index += 1) {
    const at = index * minorStep;
    const major = index % 5 === 0;
    ticks.push({
      at,
      px: offset + at * scale,
      major,
      label: major ? String(Math.round(at * 100) / 100) : '',
    });
  }
  return ticks;
}

export interface CoordinateReadout {
  absolute: CanvasPoint;
  relativeOrigin: CanvasPoint;
  relative: CanvasPoint;
  distanceMm: number;
}

export function coordinateReadout(
  point: CanvasPoint,
  relativeOrigin: CanvasPoint = { x: 0, y: 0 },
): CoordinateReadout {
  const relative = { x: point.x - relativeOrigin.x, y: point.y - relativeOrigin.y };
  return {
    absolute: { x: finite(point.x), y: finite(point.y) },
    relativeOrigin: { x: finite(relativeOrigin.x), y: finite(relativeOrigin.y) },
    relative,
    distanceMm: Math.hypot(relative.x, relative.y),
  };
}

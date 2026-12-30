/**
 * PLAN 94 (§2 Canvas, View & Navigation): pure canvas-surface engine.
 * Zoom range/stops/scrubby/percent field, fit/fill/actual/print-size,
 * navigator + bird's-eye view boxes, rotate-view normalisation, flick
 * panning + overscroll clamp, rulers origin, guides + guide layouts,
 * grid lines, snapping (guides/grid/layers/document bounds), extras
 * toggles, screen modes, transparency checkerboard, canvas-size anchor
 * offsets, trim/reveal-all bounds, and the status-bar / document-tab
 * readouts. No DOM, no I/O: the panel renders these values and the
 * server stays authoritative for the document itself. Every input is
 * normalised/clamped here so stored junk can never break the view.
 * Compound §2 boxes stay unchecked until the live surfaces verify.
 */

export const CANVAS_ZOOM_MIN = 0.001;
export const CANVAS_ZOOM_MAX = 128;

/** Photoshop-style zoom stops, as scale factors (1 = 100%). */
export const CANVAS_ZOOM_STOPS = [
  0.001, 0.002, 0.003, 0.004, 0.005, 0.00625, 0.0083, 0.01, 0.0125, 0.0167, 0.02, 0.025, 0.033,
  0.04, 0.05, 0.0625, 0.083, 0.1, 0.125, 0.167, 0.2, 0.25, 0.333, 0.4, 0.5, 0.667, 0.75, 1, 1.5, 2,
  3, 4, 5, 6, 8, 12, 16, 24, 32, 48, 64, 96, 128,
] as const;

const finiteOr = (value: number, fallback: number): number =>
  Number.isFinite(value) ? value : fallback;

export function clampCanvasZoom(zoom: number): number {
  return Math.min(CANVAS_ZOOM_MAX, Math.max(CANVAS_ZOOM_MIN, finiteOr(zoom, 1)));
}

/** Next zoom stop in `direction` (+1 in, -1 out); clamps at both ends. */
export function canvasZoomStep(zoom: number, direction: 1 | -1): number {
  const current = clampCanvasZoom(zoom);
  if (direction > 0) {
    return CANVAS_ZOOM_STOPS.find((stop) => stop > current * 1.0001) ?? CANVAS_ZOOM_MAX;
  }
  const below = [...CANVAS_ZOOM_STOPS].reverse().find((stop) => stop < current * 0.9999);
  return below ?? CANVAS_ZOOM_MIN;
}

/** Scrubby zoom: dragging right zooms in exponentially, left zooms out. */
export function scrubbyCanvasZoom(zoom: number, dragPx: number): number {
  return clampCanvasZoom(clampCanvasZoom(zoom) * Math.exp(finiteOr(dragPx, 0) / 200));
}

export function formatCanvasZoom(zoom: number): string {
  const percent = clampCanvasZoom(zoom) * 100;
  const rounded = percent >= 100 ? Math.round(percent) : Math.round(percent * 10) / 10;
  return `${rounded}%`;
}

/** Parse a status-bar zoom field ("50%", "50", "0.5x"); null when junk. */
export function parseCanvasZoomPercent(text: string): number | null {
  const match = /^\s*(\d+(?:\.\d+)?)\s*(%|x)?\s*$/i.exec(text);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value) || value <= 0) return null;
  return clampCanvasZoom(match[2]?.toLowerCase() === 'x' ? value : value / 100);
}

/** Pixel grid shows above 500% (strictly greater, as in Photoshop). */
export function canvasPixelGridVisible(zoom: number): boolean {
  return clampCanvasZoom(zoom) > 5;
}

export interface CanvasSize {
  width: number;
  height: number;
}

const positiveSize = (size: CanvasSize): CanvasSize => ({
  width: Math.max(1, finiteOr(size.width, 1)),
  height: Math.max(1, finiteOr(size.height, 1)),
});

export function fitCanvasZoom(document: CanvasSize, viewport: CanvasSize, paddingPx = 0): number {
  const doc = positiveSize(document);
  const view = positiveSize(viewport);
  const pad = Math.max(0, finiteOr(paddingPx, 0)) * 2;
  const widthZoom = Math.max(1, view.width - pad) / doc.width;
  const heightZoom = Math.max(1, view.height - pad) / doc.height;
  return clampCanvasZoom(Math.min(widthZoom, heightZoom));
}

export function fillCanvasZoom(document: CanvasSize, viewport: CanvasSize): number {
  const doc = positiveSize(document);
  const view = positiveSize(viewport);
  return clampCanvasZoom(Math.max(view.width / doc.width, view.height / doc.height));
}

/** Print Size: document pixels at `resolutionPpi` shown at screen ppi. */
export function printSizeCanvasZoom(resolutionPpi: number, screenPpi = 96): number {
  const ppi = Math.max(1, finiteOr(resolutionPpi, 72));
  return clampCanvasZoom(Math.max(1, finiteOr(screenPpi, 96)) / ppi);
}

export interface CanvasRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Visible document rect for the Navigator view box. Pan is the screen
 * offset of the document centre from the viewport centre (panel model).
 */
export function canvasVisibleRect(
  document: CanvasSize,
  viewport: CanvasSize,
  zoom: number,
  pan: { panX: number; panY: number },
): CanvasRect {
  const doc = positiveSize(document);
  const view = positiveSize(viewport);
  const scale = clampCanvasZoom(zoom);
  const width = Math.min(doc.width, view.width / scale);
  const height = Math.min(doc.height, view.height / scale);
  const centreX = doc.width / 2 - finiteOr(pan.panX, 0) / scale;
  const centreY = doc.height / 2 - finiteOr(pan.panY, 0) / scale;
  return {
    x: Math.min(doc.width - width, Math.max(0, centreX - width / 2)),
    y: Math.min(doc.height - height, Math.max(0, centreY - height / 2)),
    width,
    height,
  };
}

/** Navigator thumbnail box for a visible rect, in thumbnail pixels. */
export function navigatorViewBox(
  document: CanvasSize,
  thumbnail: CanvasSize,
  visible: CanvasRect,
): CanvasRect {
  const doc = positiveSize(document);
  const thumb = positiveSize(thumbnail);
  const scale = Math.min(thumb.width / doc.width, thumb.height / doc.height);
  return {
    x: visible.x * scale,
    y: visible.y * scale,
    width: visible.width * scale,
    height: visible.height * scale,
  };
}

/** Bird's-eye overview zoom: fit the whole document, never zoom in. */
export function birdsEyeCanvasZoom(
  document: CanvasSize,
  viewport: CanvasSize,
  currentZoom: number,
): number {
  return Math.min(clampCanvasZoom(currentZoom), fitCanvasZoom(document, viewport));
}

/** Rotate View angle normalised to (-180, 180]; Shift snaps to 15°. */
export function normalizeViewRotation(degrees: number, snapTo15 = false): number {
  let angle = finiteOr(degrees, 0) % 360;
  if (angle > 180) angle -= 360;
  if (angle <= -180) angle += 360;
  if (snapTo15) angle = Math.round(angle / 15) * 15;
  return angle === 0 ? 0 : angle;
}

/**
 * Flick panning: distance travelled after `elapsedMs` for an initial
 * velocity (px/ms) decaying with `frictionPerMs` (exponential decay,
 * integrated analytically so frame rate cannot change the result).
 */
export function flickPanDistance(
  velocityPxPerMs: number,
  elapsedMs: number,
  frictionPerMs = 0.004,
): number {
  const velocity = finiteOr(velocityPxPerMs, 0);
  const elapsed = Math.max(0, finiteOr(elapsedMs, 0));
  const friction = Math.max(0.0001, finiteOr(frictionPerMs, 0.004));
  return (velocity / friction) * (1 - Math.exp(-friction * elapsed));
}

/** Pan clamp with overscroll off; overscroll on leaves pan untouched. */
export function clampCanvasPan(
  pan: { panX: number; panY: number },
  document: CanvasSize,
  viewport: CanvasSize,
  zoom: number,
  overscroll: boolean,
): { panX: number; panY: number } {
  const clean = { panX: finiteOr(pan.panX, 0), panY: finiteOr(pan.panY, 0) };
  if (overscroll) return clean;
  const doc = positiveSize(document);
  const view = positiveSize(viewport);
  const scale = clampCanvasZoom(zoom);
  const maxX = Math.max(0, (doc.width * scale - view.width) / 2);
  const maxY = Math.max(0, (doc.height * scale - view.height) / 2);
  return {
    panX: Math.min(maxX, Math.max(-maxX, clean.panX)),
    panY: Math.min(maxY, Math.max(-maxY, clean.panY)),
  };
}

/** Ruler reading for a document coordinate given a dragged origin. */
export function rulerReading(documentPx: number, originPx: number): number {
  return finiteOr(documentPx, 0) - finiteOr(originPx, 0);
}

export type GuideOrientation = 'horizontal' | 'vertical';

export interface CanvasGuide {
  id: string;
  orientation: GuideOrientation;
  /** Document coordinate: y for horizontal guides, x for vertical. */
  position: number;
  locked: boolean;
}

export function createGuide(
  id: string,
  orientation: GuideOrientation,
  position: number,
  document: CanvasSize,
): CanvasGuide {
  const doc = positiveSize(document);
  const limit = orientation === 'horizontal' ? doc.height : doc.width;
  return {
    id,
    orientation,
    position: Math.min(limit, Math.max(0, finiteOr(position, 0))),
    locked: false,
  };
}

export type GuideMoveResult =
  | { ok: true; guides: CanvasGuide[] }
  | { ok: false; reason: 'guide-locked' | 'guide-missing'; guides: CanvasGuide[] };

/** Move a guide; locked guides refuse by name instead of no-opping. */
export function moveGuide(
  guides: CanvasGuide[],
  id: string,
  position: number,
  document: CanvasSize,
): GuideMoveResult {
  const guide = guides.find((entry) => entry.id === id);
  if (!guide) return { ok: false, reason: 'guide-missing', guides };
  if (guide.locked) return { ok: false, reason: 'guide-locked', guides };
  const moved = createGuide(id, guide.orientation, position, document);
  return {
    ok: true,
    guides: guides.map((entry) => (entry.id === id ? { ...moved, locked: entry.locked } : entry)),
  };
}

export function deleteGuide(guides: CanvasGuide[], id: string): GuideMoveResult {
  const guide = guides.find((entry) => entry.id === id);
  if (!guide) return { ok: false, reason: 'guide-missing', guides };
  if (guide.locked) return { ok: false, reason: 'guide-locked', guides };
  return { ok: true, guides: guides.filter((entry) => entry.id !== id) };
}

/** Guide layout: columns/rows with gutter and outer margins. */
export function guideLayoutPositions(input: {
  width: number;
  height: number;
  columns: number;
  rows: number;
  gutterPx?: number;
  marginPx?: number;
}): CanvasGuide[] {
  const doc = positiveSize(input);
  const gutter = Math.max(0, finiteOr(input.gutterPx ?? 0, 0));
  const margin = Math.max(0, finiteOr(input.marginPx ?? 0, 0));
  const guides: CanvasGuide[] = [];
  const axis = (
    count: number,
    length: number,
    orientation: GuideOrientation,
    prefix: string,
  ): void => {
    const cells = Math.max(1, Math.floor(finiteOr(count, 1)));
    const inner = length - margin * 2 - gutter * (cells - 1);
    const cell = inner / cells;
    for (let index = 0; index < cells; index += 1) {
      const start = margin + index * (cell + gutter);
      guides.push(createGuide(`${prefix}-${index}-start`, orientation, start, doc));
      guides.push(createGuide(`${prefix}-${index}-end`, orientation, start + cell, doc));
    }
  };
  axis(input.columns, doc.width, 'vertical', 'col');
  axis(input.rows, doc.height, 'horizontal', 'row');
  return guides;
}

/** Grid line positions along one axis, subdivisions included. */
export function gridLinePositions(lengthPx: number, everyPx: number, subdivisions = 1): number[] {
  const length = Math.max(0, finiteOr(lengthPx, 0));
  const every = Math.max(1, finiteOr(everyPx, 1));
  const subs = Math.max(1, Math.floor(finiteOr(subdivisions, 1)));
  const step = every / subs;
  const positions: number[] = [];
  for (let at = step; at < length; at += step) positions.push(Math.round(at * 1000) / 1000);
  return positions;
}

export interface SnapResult {
  point: { x: number; y: number };
  snappedXTo: number | null;
  snappedYTo: number | null;
}

/**
 * Snap a point to guides, grid, layer edges/centres and document
 * bounds within `thresholdPx` (document px). `disabled` is the
 * Ctrl-during-drag override: the point passes through untouched.
 */
export function snapCanvasPoint(
  point: { x: number; y: number },
  options: {
    document: CanvasSize;
    guides?: CanvasGuide[];
    gridEveryPx?: number;
    layerEdgesX?: number[];
    layerEdgesY?: number[];
    thresholdPx?: number;
    disabled?: boolean;
  },
): SnapResult {
  const clean = { x: finiteOr(point.x, 0), y: finiteOr(point.y, 0) };
  if (options.disabled) return { point: clean, snappedXTo: null, snappedYTo: null };
  const doc = positiveSize(options.document);
  const threshold = Math.max(0, finiteOr(options.thresholdPx ?? 6, 6));
  const guides = options.guides ?? [];
  const grid = Math.max(0, finiteOr(options.gridEveryPx ?? 0, 0));
  const candidatesX = [
    0,
    doc.width / 2,
    doc.width,
    ...guides.filter((g) => g.orientation === 'vertical').map((g) => g.position),
    ...(options.layerEdgesX ?? []),
  ];
  const candidatesY = [
    0,
    doc.height / 2,
    doc.height,
    ...guides.filter((g) => g.orientation === 'horizontal').map((g) => g.position),
    ...(options.layerEdgesY ?? []),
  ];
  if (grid > 0) {
    candidatesX.push(Math.round(clean.x / grid) * grid);
    candidatesY.push(Math.round(clean.y / grid) * grid);
  }
  const snapAxis = (value: number, candidates: number[]): number | null => {
    let best: number | null = null;
    for (const candidate of candidates) {
      if (!Number.isFinite(candidate)) continue;
      if (Math.abs(candidate - value) <= threshold) {
        if (best === null || Math.abs(candidate - value) < Math.abs(best - value)) {
          best = candidate;
        }
      }
    }
    return best;
  };
  const snappedXTo = snapAxis(clean.x, candidatesX);
  const snappedYTo = snapAxis(clean.y, candidatesY);
  return {
    point: { x: snappedXTo ?? clean.x, y: snappedYTo ?? clean.y },
    snappedXTo,
    snappedYTo,
  };
}

export const CANVAS_EXTRAS = [
  'selection-edges',
  'target-path',
  'grid',
  'guides',
  'count',
  'slices',
  'annotations',
  'layer-edges',
  'smart-guides',
  '3d-extras',
  'uv-overlays',
] as const;

export type CanvasExtra = (typeof CANVAS_EXTRAS)[number];

export function normalizeCanvasExtras(raw: unknown): Record<CanvasExtra, boolean> {
  const source = (raw ?? {}) as Record<string, unknown>;
  const extras = {} as Record<CanvasExtra, boolean>;
  for (const extra of CANVAS_EXTRAS) extras[extra] = source[extra] !== false;
  return extras;
}

export function toggleCanvasExtra(
  extras: Record<CanvasExtra, boolean>,
  extra: CanvasExtra,
): Record<CanvasExtra, boolean> {
  return { ...extras, [extra]: !extras[extra] };
}

export type CanvasScreenMode = 'standard' | 'full-screen-menu' | 'full-screen';

export function nextCanvasScreenMode(mode: CanvasScreenMode): CanvasScreenMode {
  if (mode === 'standard') return 'full-screen-menu';
  if (mode === 'full-screen-menu') return 'full-screen';
  return 'standard';
}

export function canvasScreenModeChrome(mode: CanvasScreenMode): {
  menuBar: boolean;
  panels: boolean;
} {
  return {
    menuBar: mode !== 'full-screen',
    panels: mode === 'standard',
  };
}

/** Transparency checkerboard cell (0/1) for a document point. */
export function checkerboardCell(x: number, y: number, cellPx: number): 0 | 1 {
  const cell = Math.max(1, finiteOr(cellPx, 8));
  const parity =
    Math.abs(Math.floor(finiteOr(x, 0) / cell) + Math.floor(finiteOr(y, 0) / cell)) % 2;
  return parity === 0 ? 0 : 1;
}

/**
 * Canvas Size anchor offset: where the old canvas lands inside the new
 * one for a 9-point anchor (0 top-left … 4 centre … 8 bottom-right).
 */
export function canvasSizeAnchorOffset(
  oldSize: CanvasSize,
  newSize: CanvasSize,
  anchor: number,
): { x: number; y: number } {
  const oldDoc = positiveSize(oldSize);
  const newDoc = positiveSize(newSize);
  const index = Math.min(8, Math.max(0, Math.floor(finiteOr(anchor, 4))));
  const column = index % 3;
  const row = Math.floor(index / 3);
  return {
    x: ((newDoc.width - oldDoc.width) / 2) * column,
    y: ((newDoc.height - oldDoc.height) / 2) * row,
  };
}

/** Trim bounds from an alpha plane; null when fully transparent. */
export function trimAlphaBounds(
  alpha: ArrayLike<number>,
  width: number,
  height: number,
  threshold = 0,
): CanvasRect | null {
  const w = Math.max(0, Math.floor(finiteOr(width, 0)));
  const h = Math.max(0, Math.floor(finiteOr(height, 0)));
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if ((alpha[y * w + x] ?? 0) > threshold) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

/** Reveal All: union of the canvas and every layer bound. */
export function revealAllBounds(document: CanvasSize, layerBounds: CanvasRect[]): CanvasRect {
  const doc = positiveSize(document);
  let left = 0;
  let top = 0;
  let right = doc.width;
  let bottom = doc.height;
  for (const bound of layerBounds) {
    left = Math.min(left, finiteOr(bound.x, 0));
    top = Math.min(top, finiteOr(bound.y, 0));
    right = Math.max(right, finiteOr(bound.x, 0) + Math.max(0, finiteOr(bound.width, 0)));
    bottom = Math.max(bottom, finiteOr(bound.y, 0) + Math.max(0, finiteOr(bound.height, 0)));
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

export interface CanvasStatusReadout {
  dimensions: string;
  resolution: string;
  zoom: string;
  documentSizes: string;
  colourProfile: string;
  currentTool: string;
}

export function canvasStatusReadout(input: {
  width: number;
  height: number;
  resolutionPpi: number;
  zoom: number;
  flatBytes: number;
  layeredBytes: number;
  colourProfile: string;
  currentTool: string;
}): CanvasStatusReadout {
  const megabytes = (bytes: number): string =>
    `${(Math.max(0, finiteOr(bytes, 0)) / 1_000_000).toFixed(1)}M`;
  return {
    dimensions:
      `${Math.round(finiteOr(input.width, 0))} x ` + `${Math.round(finiteOr(input.height, 0))} px`,
    resolution: `${Math.round(Math.max(1, finiteOr(input.resolutionPpi, 72)))} ppi`,
    zoom: formatCanvasZoom(input.zoom),
    documentSizes: `${megabytes(input.flatBytes)}/${megabytes(input.layeredBytes)}`,
    colourProfile: input.colourProfile || 'sRGB',
    currentTool: input.currentTool || 'move',
  };
}

/** Document tab label with modified / mode / depth / artboard / cloud marks. */
export function documentTabLabel(input: {
  name: string;
  modified: boolean;
  colourMode: string;
  bitDepth: number;
  artboardCount: number;
  cloudState: 'local' | 'synced' | 'syncing';
}): string {
  const parts = [input.name || 'Untitled'];
  if (input.modified) parts[0] = `${parts[0]}*`;
  const marks = [`${input.colourMode}/${input.bitDepth}`];
  if (input.artboardCount > 0) marks.push(`${input.artboardCount} artboards`);
  if (input.cloudState !== 'local') marks.push(input.cloudState);
  return `${parts[0]} (${marks.join(', ')})`;
}

/**
 * Navigator (§2): thumbnail fit, view-box drag/resize and the zoom
 * slider. The panel view model is `zoom` as a multiplier over the
 * fit-to-viewport scale plus a centre pan in screen px; the helpers
 * below convert between that model, absolute zoom (1 = 100%, one
 * document pixel per screen pixel, as Photoshop reports it) and
 * document coordinates, so the navigator, status bar and canvas can
 * never disagree about what is visible.
 */

/** Fit scale: screen px per document px when the whole document fits. */
export function canvasFitScale(document: CanvasSize, viewport: CanvasSize): number {
  const doc = positiveSize(document);
  const view = positiveSize(viewport);
  return Math.min(view.width / doc.width, view.height / doc.height);
}

/** Absolute zoom for a panel view zoom at a given fit scale. */
export function canvasAbsoluteZoom(viewZoom: number, fitScale: number): number {
  return clampCanvasZoom(finiteOr(viewZoom, 1) * Math.max(0.000001, finiteOr(fitScale, 1)));
}

/** Panel view zoom that yields `absoluteZoom` at a given fit scale. */
export function canvasViewZoomForAbsolute(absoluteZoom: number, fitScale: number): number {
  return clampCanvasZoom(clampCanvasZoom(absoluteZoom) / Math.max(0.000001, finiteOr(fitScale, 1)));
}

/** Navigator thumbnail size: document aspect fitted inside `max`. */
export function navigatorThumbnailSize(document: CanvasSize, max: CanvasSize): CanvasSize {
  const doc = positiveSize(document);
  const box = positiveSize(max);
  const scale = Math.min(box.width / doc.width, box.height / doc.height);
  return {
    width: Math.max(1, Math.round(doc.width * scale)),
    height: Math.max(1, Math.round(doc.height * scale)),
  };
}

/**
 * Pan that centres `point` (document px, clamped into the document)
 * in the viewport at `effectiveScale` screen px per document px.
 * This is the navigator view-box drag: wherever the box is dragged,
 * its centre lands under the pointer.
 */
export function navigatorPanForPoint(
  document: CanvasSize,
  effectiveScale: number,
  point: { x: number; y: number },
): { panX: number; panY: number } {
  const doc = positiveSize(document);
  const scale = Math.max(0.000001, finiteOr(effectiveScale, 1));
  const x = Math.min(doc.width, Math.max(0, finiteOr(point.x, doc.width / 2)));
  const y = Math.min(doc.height, Math.max(0, finiteOr(point.y, doc.height / 2)));
  return { panX: (doc.width / 2 - x) * scale, panY: (doc.height / 2 - y) * scale };
}

/**
 * View zoom from resizing the navigator view box: `visibleFraction`
 * is the share of the document width the box should cover (dragging
 * the box corner), so the effective scale is the viewport width over
 * that share of the document. Fractions at or above 1 mean the whole
 * document is visible and zoom out no further than fit.
 */
export function navigatorViewZoomForBoxFraction(
  document: CanvasSize,
  viewport: CanvasSize,
  visibleFraction: number,
): number {
  const doc = positiveSize(document);
  const view = positiveSize(viewport);
  const fraction = Math.min(1, Math.max(0.0001, finiteOr(visibleFraction, 1)));
  const effectiveScale = view.width / (doc.width * fraction);
  return canvasViewZoomForAbsolute(effectiveScale, canvasFitScale(doc, view));
}

/**
 * Navigator zoom slider: logarithmic across the full 0.1%–12800%
 * absolute range, so equal slider travel means equal zoom ratios.
 * Position is 0..1; the pair round-trips.
 */
export function navigatorSliderZoom(position: number): number {
  const clamped = Math.min(1, Math.max(0, finiteOr(position, 0)));
  const ratio = CANVAS_ZOOM_MAX / CANVAS_ZOOM_MIN;
  return clampCanvasZoom(CANVAS_ZOOM_MIN * ratio ** clamped);
}

export function navigatorZoomSliderPosition(absoluteZoom: number): number {
  const ratio = CANVAS_ZOOM_MAX / CANVAS_ZOOM_MIN;
  return Math.log(clampCanvasZoom(absoluteZoom) / CANVAS_ZOOM_MIN) / Math.log(ratio);
}

/**
 * Navigator view-box colour from the stored guides/grid preference
 * (one configurable colour for canvas extras); junk falls back to
 * the Photoshop-style red so the box is always visible.
 */
export function resolveNavigatorBoxColour(preferences: unknown): string {
  const guides = (preferences as { guidesGridSlices?: { guideColour?: unknown } } | null)
    ?.guidesGridSlices;
  const colour = guides?.guideColour;
  return typeof colour === 'string' && /^#[0-9a-f]{6}$/i.test(colour) ? colour : '#ff0000';
}

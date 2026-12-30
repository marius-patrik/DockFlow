import type { Rect } from './artboard-view';
import type {
  Vec,
  VectorDocument,
} from './model';
/**
 * Artboard resize-handle geometry (parity §2): the eight handles a canvas
 * overlay draws on the active artboard, hit-testing them, and the drag
 * maths behind them — opposite edge anchored, Alt resizes from the centre,
 * Shift constrains proportions, optional snap increment, and a minimum
 * size clamp so a board never flips or collapses. Artwork keeps its
 * document coordinates; only the board rect changes. Pure, shared
 * client/server.
 */

export type ArtboardResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export interface ArtboardResizeOptions {
  /** Shift: keep the board's width/height ratio. */
  constrainProportions?: boolean | undefined;
  /** Alt: resize symmetrically about the board centre. */
  fromCentre?: boolean | undefined;
  minWidth?: number | undefined;
  minHeight?: number | undefined;
  /** Round dragged edges to this increment (points); 0/absent = free. */
  snap?: number | undefined;
}

/** Handle anchor points on a board rect, corners first. */
export function artboardResizeHandles(rect: Rect): { handle: ArtboardResizeHandle; point: Vec }[] {
  const { x, y, width: w, height: h } = rect;
  return [
    { handle: 'nw', point: { x, y } },
    { handle: 'ne', point: { x: x + w, y } },
    { handle: 'se', point: { x: x + w, y: y + h } },
    { handle: 'sw', point: { x, y: y + h } },
    { handle: 'n', point: { x: x + w / 2, y } },
    { handle: 'e', point: { x: x + w, y: y + h / 2 } },
    { handle: 's', point: { x: x + w / 2, y: y + h } },
    { handle: 'w', point: { x, y: y + h / 2 } },
  ];
}

/** CSS cursor for a resize handle, for the canvas overlay. */
export function artboardResizeCursor(handle: ArtboardResizeHandle): string {
  switch (handle) {
    case 'nw':
    case 'se':
      return 'nwse-resize';
    case 'ne':
    case 'sw':
      return 'nesw-resize';
    case 'n':
    case 's':
      return 'ns-resize';
    case 'e':
    case 'w':
      return 'ew-resize';
  }
}

/**
 * Nearest handle within `tolerance` document units of `point` (the caller
 * divides its screen tolerance by zoom), or null. Corners win ties.
 */
export function hitTestArtboardResizeHandle(
  rect: Rect,
  point: Vec,
  tolerance: number,
): ArtboardResizeHandle | null {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || tolerance < 0) return null;
  let best: ArtboardResizeHandle | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const { handle, point: anchor } of artboardResizeHandles(rect)) {
    const dist = Math.hypot(anchor.x - point.x, anchor.y - point.y);
    if (dist <= tolerance && dist < bestDist) {
      best = handle;
      bestDist = dist;
    }
  }
  return best;
}

interface Edges {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface Dragged {
  west: boolean;
  east: boolean;
  north: boolean;
  south: boolean;
}

const draggedEdges = (handle: ArtboardResizeHandle): Dragged => ({
  west: handle === 'nw' || handle === 'w' || handle === 'sw',
  east: handle === 'ne' || handle === 'e' || handle === 'se',
  north: handle === 'nw' || handle === 'n' || handle === 'ne',
  south: handle === 'sw' || handle === 's' || handle === 'se',
});

/** Edges after moving the dragged side(s) to the point (mirrored if centre). */
function moveDraggedEdges(
  rect: Rect,
  drags: Dragged,
  point: Vec,
  snap: number,
  fromCentre: boolean,
): Edges {
  const snapped = (value: number) => (snap ? Math.round(value / snap) * snap : value);
  const centre = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  const edges: Edges = {
    left: drags.west ? snapped(point.x) : rect.x,
    right: drags.east ? snapped(point.x) : rect.x + rect.width,
    top: drags.north ? snapped(point.y) : rect.y,
    bottom: drags.south ? snapped(point.y) : rect.y + rect.height,
  };
  if (fromCentre && (drags.west || drags.east)) {
    const half = Math.abs((drags.west ? edges.left : edges.right) - centre.x);
    edges.left = centre.x - half;
    edges.right = centre.x + half;
  }
  if (fromCentre && (drags.north || drags.south)) {
    const half = Math.abs((drags.north ? edges.top : edges.bottom) - centre.y);
    edges.top = centre.y - half;
    edges.bottom = centre.y + half;
  }
  return edges;
}

/** Shift: dominant dragged axis drives, the other follows the ratio. */
function constrainEdges(
  rect: Rect,
  drags: Dragged,
  edges: Edges,
  fromCentre: boolean,
  minWidth: number,
  minHeight: number,
): Edges {
  const ratio = rect.width / rect.height;
  const centre = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  const rawWidth = edges.right - edges.left;
  const rawHeight = edges.bottom - edges.top;
  const widthDrives =
    drags.west || drags.east
      ? !(drags.north || drags.south) || rawWidth / rect.width >= rawHeight / rect.height
      : false;
  if (widthDrives) {
    const height = Math.max(minHeight, rawWidth / ratio);
    if (fromCentre) return { ...edges, top: centre.y - height / 2, bottom: centre.y + height / 2 };
    return drags.north
      ? { ...edges, top: edges.bottom - height }
      : { ...edges, bottom: edges.top + height };
  }
  const width = Math.max(minWidth, rawHeight * ratio);
  if (fromCentre) return { ...edges, left: centre.x - width / 2, right: centre.x + width / 2 };
  return drags.west
    ? { ...edges, left: edges.right - width }
    : { ...edges, right: edges.left + width };
}

/** Minimum size: pull the dragged edge back, anchor/centre fixed. */
function clampEdges(
  rect: Rect,
  drags: Dragged,
  edges: Edges,
  fromCentre: boolean,
  minWidth: number,
  minHeight: number,
): Edges {
  const centre = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  let next = edges;
  if (next.right - next.left < minWidth) {
    if (fromCentre)
      next = { ...next, left: centre.x - minWidth / 2, right: centre.x + minWidth / 2 };
    else if (drags.west) next = { ...next, left: next.right - minWidth };
    else next = { ...next, right: next.left + minWidth };
  }
  if (next.bottom - next.top < minHeight) {
    if (fromCentre)
      next = { ...next, top: centre.y - minHeight / 2, bottom: centre.y + minHeight / 2 };
    else if (drags.north) next = { ...next, top: next.bottom - minHeight };
    else next = { ...next, bottom: next.top + minHeight };
  }
  return next;
}

/**
 * Drag `handle` of `rect` to `point`, returning the resized rect. The
 * opposite edge (or the centre, with `fromCentre`) stays fixed; dragging
 * past it clamps at the minimum size instead of flipping the board.
 */
export function resizeArtboardByHandle(
  rect: Rect,
  handle: ArtboardResizeHandle,
  point: Vec,
  options: ArtboardResizeOptions = {},
): Rect {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || rect.width <= 0 || rect.height <= 0)
    return { ...rect };
  const minWidth = Math.max(0.01, options.minWidth ?? 1);
  const minHeight = Math.max(0.01, options.minHeight ?? 1);
  const snap = options.snap && options.snap > 0 ? options.snap : 0;
  const fromCentre = options.fromCentre ?? false;
  const drags = draggedEdges(handle);
  let edges = moveDraggedEdges(rect, drags, point, snap, fromCentre);
  if (options.constrainProportions)
    edges = constrainEdges(rect, drags, edges, fromCentre, minWidth, minHeight);
  edges = clampEdges(rect, drags, edges, fromCentre, minWidth, minHeight);
  return {
    x: edges.left,
    y: edges.top,
    width: edges.right - edges.left,
    height: edges.bottom - edges.top,
  };
}

/** Live dimension readout shown while dragging a resize handle. */
export function artboardResizeReadout(
  rect: Rect,
  unit = 'pt',
): { width: number; height: number; label: string } {
  const trim = (value: number) => String(Math.round(value * 100) / 100);
  return {
    width: rect.width,
    height: rect.height,
    label: `${trim(rect.width)} × ${trim(rect.height)} ${unit}`,
  };
}

/**
 * Apply a handle drag to one artboard in the document. Unknown id returns
 * the document unchanged; artwork nodes are never touched.
 */
export function applyArtboardResize(
  doc: VectorDocument,
  artboardId: string,
  handle: ArtboardResizeHandle,
  point: Vec,
  options: ArtboardResizeOptions = {},
): VectorDocument {
  if (!doc.artboards.some((board) => board.id === artboardId)) return doc;
  return {
    ...doc,
    artboards: doc.artboards.map((board) =>
      board.id === artboardId
        ? { ...board, ...resizeArtboardByHandle(board, handle, point, options) }
        : board,
    ),
  };
}

/**
 * PCB canvas view maths (slice 44, .agents/notes/plans/kicad-board-canvas.md):
 * anchored zoom, pan, screen↔board conversion with mirror flip, copper
 * layer cycling / pair swap, drag-box mode. Pure; BoardEditor renders.
 */
import type { Bounds } from './board-navigation';

export interface BoardView {
  x: number;
  y: number;
  scale: number;
}

export const MIN_SCALE = 0.5;
export const MAX_SCALE = 80;
export const CLICK_THRESHOLD_PX = 4;

const clampScale = (scale: number) =>
  Math.min(MAX_SCALE, Math.max(MIN_SCALE, Number.isFinite(scale) && scale > 0 ? scale : 1));

/** Board point → screen px. Flipped mirrors about `flipAxisX` (board mm). */
export function boardToScreen(
  view: BoardView,
  point: [number, number],
  flipped = false,
  flipAxisX = 0,
): [number, number] {
  const bx = flipped ? 2 * flipAxisX - point[0] : point[0];
  return [view.x + bx * view.scale, view.y + point[1] * view.scale];
}

/** Screen px → board point, exact inverse of boardToScreen. */
export function screenToBoard(
  view: BoardView,
  point: [number, number],
  flipped = false,
  flipAxisX = 0,
): [number, number] {
  const bx = (point[0] - view.x) / view.scale;
  return [flipped ? 2 * flipAxisX - bx : bx, (point[1] - view.y) / view.scale];
}

/** Zoom by `factor` keeping the board point under `anchorPx` fixed. */
export function zoomAtPoint(
  view: BoardView,
  anchorPx: [number, number],
  factor: number,
  flipped = false,
  flipAxisX = 0,
): BoardView {
  const scale = clampScale(view.scale * (Number.isFinite(factor) && factor > 0 ? factor : 1));
  const board = screenToBoard(view, anchorPx, flipped, flipAxisX);
  const bx = flipped ? 2 * flipAxisX - board[0] : board[0];
  return { x: anchorPx[0] - bx * scale, y: anchorPx[1] - board[1] * scale, scale };
}

export function panBy(view: BoardView, dxPx: number, dyPx: number): BoardView {
  return { ...view, x: view.x + dxPx, y: view.y + dyPx };
}

/** Next/previous copper layer, wrapping; unknown current starts at an end. */
export function cycleLayer(layers: string[], current: string, direction: 1 | -1): string {
  if (layers.length === 0) return current;
  const index = layers.indexOf(current);
  if (index < 0)
    return direction === 1 ? (layers[0] as string) : (layers[layers.length - 1] as string);
  return layers[(index + direction + layers.length) % layers.length] as string;
}

export interface LayerPair {
  primary: string;
  secondary: string;
}

/** Swap the routing layer pair; active layer becomes the old secondary. */
export function swapLayerPair(pair: LayerPair): LayerPair {
  return { primary: pair.secondary, secondary: pair.primary };
}

/** Normalise a pair against available copper layers, junk-tolerant. */
export function normalizeLayerPair(raw: unknown, layers: string[]): LayerPair {
  const obj = (raw ?? {}) as Partial<LayerPair>;
  const primary =
    typeof obj.primary === 'string' && layers.includes(obj.primary)
      ? obj.primary
      : (layers[0] ?? 'F.Cu');
  const secondary =
    typeof obj.secondary === 'string' && layers.includes(obj.secondary) && obj.secondary !== primary
      ? obj.secondary
      : (layers.find((layer) => layer !== primary) ?? primary);
  return { primary, secondary };
}

/**
 * Drag-box selection mode, KiCad convention: dragging left→right selects
 * fully-contained items, right→left selects intersecting items.
 */
export function dragBoxMode(
  startBoard: [number, number],
  endBoard: [number, number],
): 'contain' | 'intersect' {
  return endBoard[0] >= startBoard[0] ? 'contain' : 'intersect';
}

export function dragBoxRect(startBoard: [number, number], endBoard: [number, number]): Bounds {
  return {
    minX: Math.min(startBoard[0], endBoard[0]),
    minY: Math.min(startBoard[1], endBoard[1]),
    maxX: Math.max(startBoard[0], endBoard[0]),
    maxY: Math.max(startBoard[1], endBoard[1]),
  };
}

/** True when pointer travel stayed a click, not a drag. */
export function isClickTravel(
  startPx: [number, number],
  endPx: [number, number],
  thresholdPx = CLICK_THRESHOLD_PX,
): boolean {
  return Math.hypot(endPx[0] - startPx[0], endPx[1] - startPx[1]) <= thresholdPx;
}

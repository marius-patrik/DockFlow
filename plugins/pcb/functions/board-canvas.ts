/**
 * PCB canvas view maths (slice 44, .agents/requirements/kicad-board-canvas.md):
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
export { zoomAtPoint } from './board-canvas-zoom-at-point';
export { boardToScreen } from './board-to-screen';
export { cycleLayer } from './cycle-layer';
export { panBy } from './pan-by';
export { screenToBoard } from './screen-to-board';

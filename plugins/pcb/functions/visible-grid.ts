import { gridStepMm } from './grid-step-mm';
import {
  type CanvasViewport,
  type GridLine,
  MAX_GRID_LINES,
  type VisibleGrid,
} from './schematic-canvas';
import { clampScale, type SchematicView } from './schematic-editor';
import { screenToSheet } from './screen-to-sheet';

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

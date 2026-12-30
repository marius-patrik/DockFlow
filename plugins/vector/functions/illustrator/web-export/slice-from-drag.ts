import { newId, type SliceDef, type VectorDocument } from '../model';
import type { SliceDragOptions } from './web-export-types';

/**
 * Canvas Slice tool geometry: a drag (any direction) becomes a slice.
 * Sub-2px drags are clicks and produce no slice (Illustrator behaviour:
 * a click with the Slice tool does nothing). Edges snap to whole
 * pixels by default so exported slice images tile without seams.
 */
export function sliceFromDrag(
  doc: VectorDocument,
  start: { x: number; y: number },
  end: { x: number; y: number },
  options: SliceDragOptions = {},
): SliceDef | null {
  let dx = end.x - start.x;
  let dy = end.y - start.y;
  if (options.square) {
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    dx = Math.sign(dx || 1) * side;
    dy = Math.sign(dy || 1) * side;
  }
  let x = options.fromCentre ? start.x - Math.abs(dx) : Math.min(start.x, start.x + dx);
  let y = options.fromCentre ? start.y - Math.abs(dy) : Math.min(start.y, start.y + dy);
  let width = options.fromCentre ? Math.abs(dx) * 2 : Math.abs(dx);
  let height = options.fromCentre ? Math.abs(dy) * 2 : Math.abs(dy);
  if (options.snapToPixel !== false) {
    const x2 = Math.round(x + width);
    const y2 = Math.round(y + height);
    x = Math.round(x);
    y = Math.round(y);
    width = x2 - x;
    height = y2 - y;
  }
  if (width < 2 || height < 2) return null;
  return {
    id: newId('slice'),
    name: options.name || `Slice ${doc.slices.length + 1}`,
    x,
    y,
    width,
    height,
    type: options.type ?? 'image',
  };
}

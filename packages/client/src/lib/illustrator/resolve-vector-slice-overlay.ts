import type { SliceDef } from './model';
import type { VectorPreferences } from './workspace';

export interface VectorSliceOverlayItem {
  id: string;
  name: string;
  /** 1-based slice number, or null when the preference hides numbers. */
  number: number | null;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface VectorSliceOverlay {
  lineColor: string;
  items: VectorSliceOverlayItem[];
}

const DEFAULT_SLICE_LINE_COLOR = '#e03131';

/**
 * Slices preferences (§23): slice line colour and show-numbers drive
 * the canvas slice overlay. An invalid colour falls back to the
 * catalogue default; degenerate slices (non-finite or non-positive
 * size) are not drawn, but surviving slices keep their document
 * numbering so badges match the Export panel order.
 */
export function resolveVectorSliceOverlay(
  prefs: VectorPreferences,
  slices: readonly SliceDef[],
): VectorSliceOverlay {
  const lineColor = /^#[0-9a-f]{6}$/i.test(prefs.slices.lineColor)
    ? prefs.slices.lineColor
    : DEFAULT_SLICE_LINE_COLOR;
  const items = slices.flatMap((slice, index) => {
    const { x, y, width, height } = slice;
    if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return [];
    return [
      {
        id: slice.id,
        name: slice.name,
        number: prefs.slices.showNumbers ? index + 1 : null,
        x,
        y,
        width,
        height,
      },
    ];
  });
  return { lineColor, items };
}

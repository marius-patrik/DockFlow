/** Effective resolution (ppi) of a placed image at its current size. */
export function effectivePpi(naturalWidth: number, placedWidthPt: number): number {
  if (placedWidthPt <= 0) return 0;
  return Math.round((naturalWidth / (placedWidthPt / 72)) * 10) / 10;
}

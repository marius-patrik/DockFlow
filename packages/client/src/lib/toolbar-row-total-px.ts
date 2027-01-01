/**
 * Full measured width of a global-toolbar row (UX §20 Shell): the
 * reserved focus-chip/help space plus every action's measured width
 * and the gaps between actions. This is the one definition both the
 * overflow partition (`partitionToolbarOverflow`, which compares it
 * against the allocated width) and the row's own width basis derive
 * from, so the two can never disagree about how wide the row is.
 * Widths are fractional rect measurements; the total stays fractional
 * here and callers that need a definite CSS width round up.
 */
export function toolbarRowTotalPx(
  actionCount: number,
  widths: readonly number[],
  reservedPx: number,
  gapPx: number,
): number {
  return (
    reservedPx +
    widths.reduce((sum, width) => sum + width, 0) +
    gapPx * Math.max(0, actionCount - 1)
  );
}

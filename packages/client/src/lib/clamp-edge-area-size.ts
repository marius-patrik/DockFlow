/**
 * Clamp a secondary-area (panel/sidebar) size into the theme-var
 * bounds: below the minimum rises to it, above a positive maximum
 * falls to it, maximum 0 means unbounded. A maximum below the
 * minimum is treated as the minimum, so a hand-edited profile layer
 * can never make the area impossible to size.
 */
export function clampEdgeAreaSize(size: number, minSize: number, maxSize: number): number {
  const min = Math.max(0, Math.round(minSize));
  const max = maxSize > 0 ? Math.max(min, Math.round(maxSize)) : Number.POSITIVE_INFINITY;
  return Math.min(max, Math.max(min, Math.round(size)));
}

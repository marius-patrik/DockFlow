/** Double-tap seek zone: left third rewinds, right third forwards. */
export function doubleTapSeekSeconds(xFraction: number): number {
  if (xFraction < 1 / 3) return -10;
  if (xFraction > 2 / 3) return 10;
  return 0;
}

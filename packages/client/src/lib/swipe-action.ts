/** Swipe classification for touch controls (volume vs brightness). */
export function swipeAction(
  dx: number,
  dy: number,
  xFraction: number,
): { kind: 'volume' | 'brightness' | 'scrub' | 'none'; delta: number } {
  if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 24) return { kind: 'scrub', delta: dx / 10 };
  if (Math.abs(dy) > 24)
    return { kind: xFraction < 0.5 ? 'brightness' : 'volume', delta: -dy / 200 };
  return { kind: 'none', delta: 0 };
}

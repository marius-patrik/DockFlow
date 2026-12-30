export function onSegment(
  px: number,
  py: number,
  [ax, ay]: [number, number],
  [bx, by]: [number, number],
): boolean {
  const cross = (px - ax) * (by - ay) - (py - ay) * (bx - ax);
  if (Math.abs(cross) > 0.001) return false;
  return (
    px >= Math.min(ax, bx) - 0.001 &&
    px <= Math.max(ax, bx) + 0.001 &&
    py >= Math.min(ay, by) - 0.001 &&
    py <= Math.max(ay, by) + 0.001
  );
}

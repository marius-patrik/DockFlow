/** Elbow keeping a stretched segment on its original horizontal/vertical run. */
export function elbowForSegment(
  px: number,
  py: number,
  x: number,
  y: number,
  prev: [number, number],
  point: [number, number],
  anchored: boolean,
): [number, number] | null {
  if (Math.abs(py - y) < 0.001 && Math.abs(prev[1] - point[1]) >= 0.001)
    return anchored ? [prev[0], point[1]] : [point[0], prev[1]];
  if (Math.abs(px - x) < 0.001 && Math.abs(prev[0] - point[0]) >= 0.001)
    return anchored ? [point[0], prev[1]] : [prev[0], point[1]];
  return null;
}

export function scaleMesh(positions: number[], scale: number): number[] {
  if (scale === 1) return positions;
  return positions.map((value) => value * scale);
}

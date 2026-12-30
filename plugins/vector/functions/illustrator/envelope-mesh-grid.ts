import type { EnvelopeSpec, Vec } from './model';

/** Mesh control grid positions (normalised), offsets applied. */
export function envelopeMeshGrid(spec: EnvelopeSpec): Vec[] {
  const grid: Vec[] = [];
  for (let row = 0; row <= spec.rows; row++) {
    for (let col = 0; col <= spec.columns; col++) {
      const offset = spec.meshPoints[row * (spec.columns + 1) + col] ?? { x: 0, y: 0 };
      grid.push({ x: col / spec.columns + offset.x, y: row / spec.rows + offset.y });
    }
  }
  return grid;
}

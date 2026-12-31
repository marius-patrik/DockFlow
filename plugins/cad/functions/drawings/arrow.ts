import type { DrawingPrimitive, Vec2 } from './drawing-types';

export function arrow(at: Vec2, direction: Vec2, layer = 'DIMENSION'): DrawingPrimitive {
  const len = Math.hypot(direction[0], direction[1]) || 1;
  const d: Vec2 = [direction[0] / len, direction[1] / len];
  const perpendicular: Vec2 = [-d[1], d[0]];
  const size = 3;
  return {
    kind: 'polygon',
    layer,
    points: [
      at,
      [
        at[0] - d[0] * size + perpendicular[0] * size * 0.3,
        at[1] - d[1] * size + perpendicular[1] * size * 0.3,
      ],
      [
        at[0] - d[0] * size - perpendicular[0] * size * 0.3,
        at[1] - d[1] * size - perpendicular[1] * size * 0.3,
      ],
    ],
    fill: 'black',
  };
}

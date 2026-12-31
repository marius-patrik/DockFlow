import type { EditorGraphic } from './symbol-editor-types';

export const bodyGraphic = (halfWidth: number, halfHeight: number): EditorGraphic => ({
  type: 'rectangle',
  points: [
    [-halfWidth, halfHeight],
    [halfWidth, -halfHeight],
  ],
  fill: 'background',
  strokeWidth: 0.254,
  strokeStyle: 'default',
  unit: 0,
  bodyStyle: 1,
});

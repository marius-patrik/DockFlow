import type { SketchView, Vec } from './solve-sketch';
import { cross } from './solve-sketch-cross';
import { entityPoints } from './solve-sketch-entity-points';
import { lineDirection } from './solve-sketch-line-direction';
import { sub } from './solve-sketch-sub';

export function signedDistanceToLine(view: SketchView, point: Vec, index: number): number {
  const { start } = entityPoints(view, index);
  return cross(lineDirection(view, index), sub(point, start));
}

import type { CadPointRef } from '../cad-types';
import type { SketchView, Vec } from './solve-sketch';
import { entityPoints } from './solve-sketch-entity-points';

export function pointOf(view: SketchView, ref: CadPointRef): Vec {
  return entityPoints(view, ref.entity)[ref.point];
}

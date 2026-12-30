import type { CadConstraint, CadSketchEntity } from '../cad-types';
import type { SketchView } from './solve-sketch';
import { layoutOf } from './solve-sketch-layout-of';
import { measure } from './solve-sketch-measure';
import { pack } from './solve-sketch-pack';

/** Measured value of a dimension constraint against current geometry. */
export function measureDimension(entities: CadSketchEntity[], constraint: CadConstraint): number {
  const view: SketchView = { entities, layout: layoutOf(entities), params: pack(entities) };
  return measure(view, constraint);
}

import { type CadConstraint, type CadSketchEntity, constraintEntityIndexes } from '../cad-types';
import { formatDimensionValue } from './format-dimension-value';
import { measureConstraint } from './measure-constraint';
import type { DimensionFormatOptions, DimensionKind, MeasuredDimension } from './sketch-dimensions';

export function measureDimensions(
  entities: CadSketchEntity[],
  constraints: CadConstraint[],
  options: DimensionFormatOptions = {},
): MeasuredDimension[] {
  const out: MeasuredDimension[] = [];
  for (const constraint of constraints) {
    const measured = measureConstraint(entities, constraint);
    if (measured === null || !('value' in constraint)) continue;
    const kind = constraint.kind as DimensionKind;
    const driven = constraint.driven === true;
    out.push({
      id: constraint.id,
      kind,
      value: constraint.value,
      measured,
      driven,
      satisfied: Math.abs(measured - constraint.value) < 1e-6,
      formatted: formatDimensionValue(driven ? measured : constraint.value, {
        ...options,
        kind,
        driven,
      }),
      entities: constraintEntityIndexes(constraint),
    });
  }
  return out;
}

import type { CadConstraint } from '../cad-types';

/** Radius ⇄ diameter toggle: same geometry, value halved/doubled. */
export function toggleRadiusDiameter(constraint: CadConstraint): CadConstraint {
  if (constraint.kind === 'radius')
    return { ...constraint, kind: 'diameter', value: constraint.value * 2 };
  if (constraint.kind === 'diameter')
    return { ...constraint, kind: 'radius', value: constraint.value / 2 };
  return constraint;
}

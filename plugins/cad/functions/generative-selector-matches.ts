import type { CadSimulationSelector } from '../cad-types';
import type { Vec3 } from './generative';
import { clamp } from './generative-clamp';

export function selectorMatches(
  selector: CadSimulationSelector,
  centre: Vec3,
  bounds: { min: Vec3; max: Vec3 },
  size: Vec3,
): boolean {
  if (selector.kind === 'all') return true;
  if (selector.kind === 'sphere') {
    const c = selector.centre ?? [0, 0, 0];
    return (
      Math.hypot(centre[0] - c[0], centre[1] - c[1], centre[2] - c[2]) <= (selector.radius ?? 0)
    );
  }
  const axis = clamp(selector.axis ?? 0, 0, 2);
  const target = (selector.side === 'max' ? bounds.max[axis] : bounds.min[axis]) ?? 0;
  return Math.abs((centre[axis] ?? 0) - target) <= (size[axis] ?? 0) * 0.75;
}

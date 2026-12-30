import type { Vec3 } from './surface';
import { finite } from './surface-finite';
import { pathLength } from './surface-path-length';
import { points } from './surface-points';

/**
 * Wrap a flat curve (x = arc length, y = height) onto a cylinder of
 * the given radius about Z: arc-length preserving.
 */
export function wrapCurve(input: { points?: unknown | undefined; radius?: number | undefined }) {
  const radius = Math.max(0.001, finite(input.radius, 10));
  const wrapped = points(input.points).map((p): Vec3 => {
    const theta = p[0] / radius;
    return [radius * Math.sin(theta), p[1], radius * (Math.cos(theta) - 1)];
  });
  return { radius, points: wrapped, length: pathLength(wrapped) };
}

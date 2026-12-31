import type { BlenderLight } from './scene-types';

/** Spot cone factor at an angle from the light axis: 1 inside the
 * inner cone, smoothstep through the blend band, 0 outside. */
export function spotConeFactor(light: BlenderLight, angle: number): number {
  const outer = light.spotSize / 2;
  const inner = outer * (1 - light.spotBlend);
  if (angle <= inner) return 1;
  if (angle >= outer) return 0;
  const t = (angle - inner) / Math.max(outer - inner, 1e-9);
  return 1 - t * t * (3 - 2 * t);
}

import { hash01 } from '../geometry-nodes';
import type { BlenderParticleSystem, Vec3 } from '../scene-types';
import { add } from './add';
import { cross } from './cross';
import { normalize } from './normalize';
import { scale } from './scale';
import { tangentOf } from './tangent-of';

export function kinkOffset(
  system: BlenderParticleSystem,
  direction: Vec3,
  t: number,
  index: number,
): Vec3 {
  const { settings, seed } = system;
  if (settings.kink === 'none' || settings.kinkAmount === 0) return [0, 0, 0];
  const u = tangentOf(direction);
  const v = normalize(cross(direction, u), [0, 0, 1]);
  const phase = hash01(seed, index, 21) * Math.PI * 2;
  const angle = Math.PI * 2 * settings.kinkFrequency * t + phase;
  const amplitude = settings.kinkAmount * 0.05 * settings.hairLength;
  switch (settings.kink) {
    case 'curl':
      return add(scale(u, Math.sin(angle) * amplitude), scale(v, Math.cos(angle) * amplitude));
    case 'spiral':
      return add(
        scale(u, Math.sin(angle) * amplitude * t),
        scale(v, Math.cos(angle) * amplitude * t),
      );
    case 'wave':
      return scale(u, Math.sin(angle) * amplitude);
    case 'braid':
      return add(
        scale(u, Math.sin(angle) * amplitude),
        scale(v, Math.sin(angle + Math.PI / 2) * amplitude * 0.5),
      );
    case 'radial':
      return add(
        scale(u, Math.cos(phase) * amplitude * t),
        scale(v, Math.sin(phase) * amplitude * t),
      );
    default:
      return [0, 0, 0];
  }
}

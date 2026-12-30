import { hash01 } from '../geometry-nodes';
import type { BlenderParticleSystem } from '../scene-types';

export function particleLifetime(system: BlenderParticleSystem, index: number): number {
  const { settings } = system;
  return Math.max(
    1,
    settings.lifetime * (1 - settings.lifetimeRandom * hash01(system.seed, index, 6)),
  );
}

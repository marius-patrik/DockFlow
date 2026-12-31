import type { BlenderParticleSystem, BlenderSceneDocument } from '../scene-types';
import type { ParticleOperatorOptions } from './particle-operator-types';

export function requireSystem(
  document: BlenderSceneDocument,
  options: ParticleOperatorOptions,
): BlenderParticleSystem {
  const system = (document.particleSystems ?? []).find(
    (candidate) => candidate.id === options.systemId,
  );
  if (!system) throw new Error('Particle system not found');
  return system;
}

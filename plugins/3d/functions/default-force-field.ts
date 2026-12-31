import type { BlenderForceField, BlenderForceFieldType } from './scene-types';

export function defaultForceField(
  objectId: string,
  type: BlenderForceFieldType,
): BlenderForceField {
  return {
    id: `field-${objectId}-${type}`,
    objectId,
    type,
    strength: 1,
    flow: 0,
    noise: 0,
    seed: 0,
    falloffPower: 0,
    minDistance: 0,
    maxDistance: 0,
    direction: [0, 0, 1],
    weights: { gravity: 1, particles: 1, rigidBody: 1, cloth: 1, softBody: 1 },
  };
}

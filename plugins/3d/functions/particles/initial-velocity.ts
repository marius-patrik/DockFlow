import { hash01 } from '../geometry-nodes';
import type { BlenderObject, BlenderParticleSystem, Vec3 } from '../scene-types';
import { add } from './add';
import { normalize } from './normalize';
import type { EmissionSample } from './particle-catalogue';
import { rotateEuler } from './rotate-euler';
import { scale } from './scale';
import { tangentOf } from './tangent-of';

export function initialVelocity(
  object: BlenderObject,
  system: BlenderParticleSystem,
  sample: EmissionSample,
  index: number,
): Vec3 {
  const { settings, seed } = system;
  let velocity = add(
    scale(sample.normal, settings.velocityNormal),
    scale(tangentOf(sample.normal), settings.velocityTangent),
  );
  if (settings.velocityObject) {
    velocity = add(
      velocity,
      scale(rotateEuler([0, 0, 1], object.transform.rotation), settings.velocityObject),
    );
  }
  if (settings.velocityRandom) {
    const random: Vec3 = [
      hash01(seed, index, 7) * 2 - 1,
      hash01(seed, index, 8) * 2 - 1,
      hash01(seed, index, 9) * 2 - 1,
    ];
    velocity = add(velocity, scale(normalize(random, [0, 1, 0]), settings.velocityRandom));
  }
  return velocity;
}

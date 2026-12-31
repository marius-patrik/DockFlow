import type { BlenderParticleSystem, Vec3 } from '../scene-types';
import { add } from './add';
import { kinkOffset } from './kink-offset';
import { normalize } from './normalize';
import type { EmissionSample } from './particle-catalogue';
import { scale } from './scale';
import { tangentOf } from './tangent-of';

export function strandPoints(
  system: BlenderParticleSystem,
  sample: EmissionSample,
  index: number,
): Vec3[] {
  const { settings } = system;
  const groomScale = system.groom?.lengthScale[index] ?? 1;
  const groomOffset = system.groom?.offsets[index] ?? [0, 0, 0];
  const strandLength = settings.hairLength * sample.lengthWeight * groomScale;
  const direction = normalize(
    add(sample.normal, scale(tangentOf(sample.normal), settings.velocityTangent * 0.1)),
    sample.normal,
  );
  const droop =
    (1 - settings.dynamicsStiffness) *
    (1 - settings.pinGoal) *
    settings.gravityWeight *
    0.25 *
    strandLength;
  const points: Vec3[] = [];
  for (let segment = 0; segment <= settings.hairSegments; segment++) {
    const t = segment / settings.hairSegments;
    let point = add(sample.position, scale(direction, strandLength * t));
    point = add(point, [0, -droop * t * t, 0]);
    point = add(point, scale(groomOffset, t * t));
    point = add(point, scale(kinkOffset(system, direction, t, index), t));
    points.push(point);
  }
  return points;
}

import type { BlenderParticleSystem, BlenderSceneDocument, Vec3 } from '../scene-types';
import { add } from './add';
import { clamp } from './clamp';
import { length } from './length';
import { lerpVec } from './lerp-vec';
import { meshForParticleObject } from './mesh-for-particle-object';
import { normalize } from './normalize';
import type { ParticleOperatorOptions } from './particle-operator-types';
import { sampleEmission } from './sample-emission';
import { scale } from './scale';
import { sub } from './sub';

export function applyGroomBrush(
  document: BlenderSceneDocument,
  system: BlenderParticleSystem,
  options: ParticleOperatorOptions,
): string {
  if (system.type !== 'hair') throw new Error('Groom brushes apply to hair systems');
  const brush = options.brush ?? 'comb';
  const amount = clamp(options.amount ?? 0.1, -10, 10, 0.1);
  const object = document.objects.find((candidate) => candidate.id === system.objectId);
  const mesh = object ? meshForParticleObject(object) : null;
  if (!mesh) throw new Error('Emitter object has no mesh geometry');
  const count = system.settings.count;
  const groom = system.groom ?? { lengthScale: [], offsets: [] };
  while (groom.lengthScale.length < count) groom.lengthScale.push(1);
  while (groom.offsets.length < count) groom.offsets.push([0, 0, 0]);
  const roots: Vec3[] = [];
  const normals: Vec3[] = [];
  for (let index = 0; index < count; index++) {
    const sample = sampleEmission(mesh, system, index);
    roots.push(sample.position);
    normals.push(sample.normal);
  }
  const centroid = roots.reduce<Vec3>((sum, root) => add(sum, root), [0, 0, 0]);
  const centre = options.centre ?? scale(centroid, 1 / Math.max(1, count));
  const radius = options.radius && options.radius > 0 ? options.radius : Infinity;
  const weightAt = (index: number): number => {
    if (!Number.isFinite(radius)) return 1;
    const distance = length(sub(roots[index] as Vec3, centre));
    return clamp(1 - distance / radius, 0, 1, 0);
  };
  if (brush === 'smooth') {
    const previous = groom.offsets.map((offset) => [...offset] as Vec3);
    for (let index = 0; index < count; index++) {
      const neighbours = [index - 1, index + 1].filter((n) => n >= 0 && n < count);
      if (!neighbours.length) continue;
      const average = scale(
        neighbours.reduce<Vec3>((sum, n) => add(sum, previous[n] as Vec3), [0, 0, 0]),
        1 / neighbours.length,
      );
      groom.offsets[index] = lerpVec(
        previous[index] as Vec3,
        average,
        clamp(Math.abs(amount), 0, 1, 0.5) * weightAt(index),
      );
    }
  } else {
    for (let index = 0; index < count; index++) {
      const weight = weightAt(index);
      if (weight === 0) continue;
      if (brush === 'comb') {
        const direction = normalize(options.direction ?? [1, 0, 0], [1, 0, 0]);
        groom.offsets[index] = add(groom.offsets[index] as Vec3, scale(direction, amount * weight));
      } else if (brush === 'puff') {
        const outward = normalize(sub(roots[index] as Vec3, centre), normals[index]);
        groom.offsets[index] = add(
          groom.offsets[index] as Vec3,
          scale(add(outward, normals[index] as Vec3), amount * 0.5 * weight),
        );
      } else if (brush === 'length') {
        groom.lengthScale[index] = clamp(
          (groom.lengthScale[index] as number) * (1 + amount * weight),
          0,
          16,
          1,
        );
      } else if (brush === 'cut') {
        const remaining = clamp(amount, 0, 1, 0.5);
        groom.lengthScale[index] = Math.min(
          groom.lengthScale[index] as number,
          remaining + (1 - weight) * (groom.lengthScale[index] as number),
        );
      }
    }
  }
  system.groom = groom;
  return `Groom brush ${brush} applied to ${count} strands`;
}

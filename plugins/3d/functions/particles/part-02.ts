import { hash01 } from '../geometry-nodes';
import type { BlenderParticleSystem, BlenderSceneDocument, Vec3 } from '../scene-types';
import { add } from './add';
import { birthFrame } from './birth-frame';
import { initialVelocity } from './initial-velocity';
import { integrate } from './integrate';
import { lerpVec } from './lerp-vec';
import { meshForParticleObject } from './mesh-for-particle-object';
import {
  type EvaluatedParticle,
  type EvaluatedStrand,
  FPS,
  PARTICLE_CHILD_CAP,
  PARTICLE_PARENT_CAP,
  type ParticleEvaluation,
} from './particle-catalogue';
import { particleLifetime } from './particle-lifetime';
import { sampleEmission } from './sample-emission';
import { scale } from './scale';
import { strandPoints } from './strand-points';
import { sub } from './sub';
import { vertexGroupWeights } from './vertex-group-weights';

export function evaluateParticleSystem(
  document: BlenderSceneDocument,
  system: BlenderParticleSystem,
  frame: number,
  options?: { children?: 'display' | 'render' | 'none' },
): ParticleEvaluation {
  const warnings: string[] = [];
  const object = document.objects.find((candidate) => candidate.id === system.objectId);
  const empty: ParticleEvaluation = {
    systemId: system.id,
    type: system.type,
    frame,
    parentCount: 0,
    aliveCount: 0,
    bornCount: 0,
    deadCount: 0,
    childCount: 0,
    strandCount: 0,
    meanVelocity: [0, 0, 0],
    bounds: null,
    particles: [],
    strands: [],
    warnings,
  };
  if (!object) {
    warnings.push(`Particle system ${system.name}: emitter object missing`);
    return empty;
  }
  const mesh = meshForParticleObject(object);
  if (!mesh?.vertices.length) {
    warnings.push(`Particle system ${system.name}: emitter object has no mesh geometry`);
    return empty;
  }
  const { settings } = system;
  if (settings.count >= PARTICLE_PARENT_CAP) {
    warnings.push(`Parent count capped at ${PARTICLE_PARENT_CAP}`);
  }
  if (settings.physicsType === 'boids' || settings.physicsType === 'fluid') {
    warnings.push(
      `${settings.physicsType} physics evaluates as Newtonian in this slice (solver breadth pending)`,
    );
  }
  if (settings.densityGroup && !vertexGroupWeights(mesh, settings.densityGroup)) {
    warnings.push(`Density vertex group "${settings.densityGroup}" not found; density ignored`);
  }
  if (settings.lengthGroup && !vertexGroupWeights(mesh, settings.lengthGroup)) {
    warnings.push(`Length vertex group "${settings.lengthGroup}" not found; length ignored`);
  }

  const particles: EvaluatedParticle[] = [];
  const strands: EvaluatedStrand[] = [];
  const parentStrands: EvaluatedStrand[] = [];
  let born = 0;
  let dead = 0;
  const velocitySum: Vec3 = [0, 0, 0];

  // Keyed physics target: next system on the same object.
  const siblings = (document.particleSystems ?? []).filter(
    (candidate) => candidate.objectId === system.objectId && candidate.id !== system.id,
  );
  const keyedTarget = settings.physicsType === 'keyed' ? siblings[0] : undefined;
  if (settings.physicsType === 'keyed' && !keyedTarget) {
    warnings.push('Keyed physics needs a second particle system on the object; holding position');
  }

  for (let index = 0; index < settings.count; index++) {
    const sample = sampleEmission(mesh, system, index);
    if (hash01(system.seed, index, 31) >= sample.densityWeight && sample.densityWeight < 1) {
      continue;
    }
    const birth = birthFrame(system, index);
    const age = frame - birth;
    if (age < 0) continue;
    born += 1;
    const lifetime = system.type === 'hair' ? Infinity : particleLifetime(system, index);
    if (age >= lifetime) {
      dead += 1;
      continue;
    }
    if (system.type === 'hair') {
      const strand: EvaluatedStrand = {
        index,
        root: sample.position,
        points: strandPoints(system, sample, index),
        rootRadius: settings.rootRadius,
        tipRadius: settings.closeTip ? 0 : settings.tipRadius,
        child: false,
        parentIndex: index,
      };
      strands.push(strand);
      parentStrands.push(strand);
      continue;
    }
    const velocity = initialVelocity(object, system, sample, index);
    let position: Vec3;
    let currentVelocity: Vec3;
    if (settings.physicsType === 'none') {
      position = sample.position;
      currentVelocity = [0, 0, 0];
    } else if (settings.physicsType === 'keyed' && keyedTarget) {
      const target = sampleEmission(
        mesh,
        keyedTarget,
        index % Math.max(1, keyedTarget.settings.count),
      );
      const t = Math.min(1, age / lifetime);
      position = lerpVec(sample.position, target.position, t);
      currentVelocity = scale(sub(target.position, sample.position), FPS / lifetime);
    } else {
      const integrated = integrate(system, sample, velocity, index, age);
      position = integrated.position;
      currentVelocity = integrated.velocity;
    }
    velocitySum[0] += currentVelocity[0];
    velocitySum[1] += currentVelocity[1];
    velocitySum[2] += currentVelocity[2];
    particles.push({
      index,
      position,
      velocity: currentVelocity,
      age,
      lifetime,
      size: settings.size * (1 - settings.scaleRandom * hash01(system.seed, index, 32)),
      rotation: settings.rotation + settings.scaleRandom * hash01(system.seed, index, 33) * Math.PI,
      child: false,
      parentIndex: index,
    });
  }

  // Children.
  const childMode = options?.children ?? 'display';
  const perParent =
    settings.childrenType === 'none' || childMode === 'none'
      ? 0
      : childMode === 'render'
        ? settings.childrenRender
        : settings.childrenDisplay;
  let childCount = 0;
  if (perParent > 0 && system.type === 'hair' && parentStrands.length) {
    outer: for (const parent of parentStrands) {
      for (let child = 0; child < perParent; child++) {
        if (childCount >= PARTICLE_CHILD_CAP) {
          warnings.push(`Child strand count capped at ${PARTICLE_CHILD_CAP}`);
          break outer;
        }
        const salt = parent.index * 1009 + child;
        let points: Vec3[];
        if (settings.childrenType === 'interpolated' && parentStrands.length > 1) {
          const other = parentStrands[(parent.index + 1) % parentStrands.length] as EvaluatedStrand;
          const blend = hash01(system.seed, salt, 41);
          points = parent.points.map((point, segment) =>
            lerpVec(point, other.points[segment] ?? point, blend),
          );
        } else {
          const offset: Vec3 = [
            (hash01(system.seed, salt, 42) * 2 - 1) * (0.02 + settings.roughness * 0.05),
            (hash01(system.seed, salt, 43) * 2 - 1) * (0.02 + settings.roughness * 0.05),
            (hash01(system.seed, salt, 44) * 2 - 1) * (0.02 + settings.roughness * 0.05),
          ];
          points = parent.points.map((point, segment) => {
            const t = segment / Math.max(1, parent.points.length - 1);
            const jitter: Vec3 = [
              (hash01(system.seed, salt * 7 + segment, 45) * 2 - 1) * settings.roughness * 0.03 * t,
              (hash01(system.seed, salt * 7 + segment, 46) * 2 - 1) * settings.roughness * 0.03 * t,
              (hash01(system.seed, salt * 7 + segment, 47) * 2 - 1) * settings.roughness * 0.03 * t,
            ];
            return add(add(point, scale(offset, 1 - settings.clump * t)), jitter);
          });
        }
        strands.push({
          index: childCount,
          root: points[0] as Vec3,
          points,
          rootRadius: settings.rootRadius,
          tipRadius: settings.closeTip ? 0 : settings.tipRadius,
          child: true,
          parentIndex: parent.index,
        });
        childCount += 1;
      }
    }
  } else if (perParent > 0 && system.type === 'emitter') {
    const parents = [...particles];
    outer: for (const parent of parents) {
      for (let child = 0; child < perParent; child++) {
        if (childCount >= PARTICLE_CHILD_CAP) {
          warnings.push(`Child particle count capped at ${PARTICLE_CHILD_CAP}`);
          break outer;
        }
        const salt = parent.index * 1009 + child;
        const offset: Vec3 = [
          (hash01(system.seed, salt, 42) * 2 - 1) * (0.05 + settings.roughness * 0.1),
          (hash01(system.seed, salt, 43) * 2 - 1) * (0.05 + settings.roughness * 0.1),
          (hash01(system.seed, salt, 44) * 2 - 1) * (0.05 + settings.roughness * 0.1),
        ];
        particles.push({
          ...parent,
          index: childCount,
          position: add(parent.position, scale(offset, 1 - settings.clump * 0.5)),
          child: true,
          parentIndex: parent.index,
        });
        childCount += 1;
      }
    }
  }

  const aliveParents =
    system.type === 'hair' ? parentStrands.length : particles.filter((p) => !p.child).length;
  let bounds: ParticleEvaluation['bounds'] = null;
  const extend = (point: Vec3) => {
    if (!bounds) bounds = { min: [...point], max: [...point] };
    for (let axis = 0; axis < 3; axis++) {
      bounds.min[axis] = Math.min(bounds.min[axis] as number, point[axis] as number);
      bounds.max[axis] = Math.max(bounds.max[axis] as number, point[axis] as number);
    }
  };
  for (const particle of particles) extend(particle.position);
  for (const strand of strands) for (const point of strand.points) extend(point);

  return {
    systemId: system.id,
    type: system.type,
    frame,
    parentCount: settings.count,
    aliveCount: aliveParents,
    bornCount: born,
    deadCount: dead,
    childCount,
    strandCount: strands.length,
    meanVelocity:
      aliveParents > 0 && system.type === 'emitter'
        ? scale(velocitySum, 1 / aliveParents)
        : [0, 0, 0],
    bounds,
    particles,
    strands,
    warnings,
  };
}
export type { ParticleOperator } from './particle-operator-types';
export type { ParticleOperatorOptions } from './particle-operator-types';

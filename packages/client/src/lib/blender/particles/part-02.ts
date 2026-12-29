/** Part 2 of 3 — split from ../particles.ts; entry re-exports all parts. */
import { hash01 } from '../geometry-nodes';
import type {
  BlenderObject,
  BlenderParticleSystem,
  BlenderParticleType,
  BlenderSceneDocument,
  Vec3,
} from '../scene-types';
import type {
  EvaluatedParticle,
  EvaluatedStrand,
  ParticleEvaluation,
  ParticleSettingsPatch,
} from './part-01';
import {
  add,
  birthFrame,
  clamp,
  FPS,
  initialVelocity,
  integrate,
  length,
  lerpVec,
  meshForParticleObject,
  nextId,
  normalize,
  PARTICLE_CHILD_CAP,
  PARTICLE_PARENT_CAP,
  particleLifetime,
  sampleEmission,
  scale,
  strandPoints,
  sub,
  vertexGroupWeights,
} from './part-01';
import { uniqueObjectName } from './part-03';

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

// --- operators ------------------------------------------------------------

export type ParticleOperator =
  | 'add'
  | 'remove'
  | 'duplicate'
  | 'copyToSelected'
  | 'rename'
  | 'setType'
  | 'updateSettings'
  | 'setSeed'
  | 'toggleViewport'
  | 'toggleRender'
  | 'bake'
  | 'freeBake'
  | 'groom'
  | 'clearGroom'
  | 'convertToCurves'
  | 'convertToPointCloud';

export interface ParticleOperatorOptions {
  systemId?: string;
  objectId?: string;
  targetObjectIds?: string[];
  name?: string;
  type?: BlenderParticleType;
  seed?: number;
  settings?: ParticleSettingsPatch;
  frame?: number;
  brush?: 'comb' | 'length' | 'puff' | 'cut' | 'smooth';
  amount?: number;
  direction?: Vec3;
  centre?: Vec3;
  radius?: number;
}

export interface ParticleOperatorResult {
  system?: BlenderParticleSystem;
  createdObjectId?: string;
  evaluation?: ParticleEvaluation;
  message: string;
}

export function uniqueSystemName(document: BlenderSceneDocument, base: string): string {
  const names = new Set((document.particleSystems ?? []).map((system) => system.name));
  if (!names.has(base)) return base;
  let i = 1;
  while (names.has(`${base}.${String(i).padStart(3, '0')}`)) i += 1;
  return `${base}.${String(i).padStart(3, '0')}`;
}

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

export function convertHairToCurves(
  document: BlenderSceneDocument,
  system: BlenderParticleSystem,
  options: ParticleOperatorOptions,
): ParticleOperatorResult {
  if (system.type !== 'hair') throw new Error('Convert to curves applies to hair systems');
  const evaluation = evaluateParticleSystem(
    document,
    system,
    options.frame ?? system.settings.frameStart,
  );
  const emitter = document.objects.find((object) => object.id === system.objectId);
  const object: BlenderObject = {
    id: nextId('hair-curves'),
    name: uniqueObjectName(document, `${system.name} Curves`),
    kind: 'curve',
    transform: emitter
      ? structuredClone(emitter.transform)
      : { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    color: emitter?.color ?? '#8a8f98',
    visible: true,
    curve: {
      splines: evaluation.strands.map((strand) => ({
        type: 'poly' as const,
        cyclic: false,
        order: 2,
        useEndpoint: true,
        points: strand.points.map((point, segment) => ({
          co: point,
          handleType: 'vector' as const,
          radius:
            strand.rootRadius +
            (strand.tipRadius - strand.rootRadius) *
              (segment / Math.max(1, strand.points.length - 1)),
          tilt: 0,
          weight: 1,
        })),
      })),
      resolutionU: 1,
      bevelDepth: system.settings.rootRadius,
      bevelResolution: 1,
      extrudeDepth: 0,
      fillCaps: false,
      twistMethod: 'minimum',
    },
  };
  document.objects.push(object);
  return {
    system,
    createdObjectId: object.id,
    evaluation,
    message: `Converted ${evaluation.strandCount} hair strands to curve object ${object.name}`,
  };
}

export function convertEmitterToPointCloud(
  document: BlenderSceneDocument,
  system: BlenderParticleSystem,
  options: ParticleOperatorOptions,
): ParticleOperatorResult {
  if (system.type !== 'emitter') {
    throw new Error('Convert to point cloud applies to emitter systems');
  }
  const evaluation = evaluateParticleSystem(
    document,
    system,
    options.frame ?? system.settings.frameStart + system.settings.lifetime / 2,
  );
  const emitter = document.objects.find((object) => object.id === system.objectId);
  const object: BlenderObject = {
    id: nextId('particle-cloud'),
    name: uniqueObjectName(document, `${system.name} Points`),
    kind: 'pointCloud',
    transform: emitter
      ? structuredClone(emitter.transform)
      : { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    color: emitter?.color ?? '#8a8f98',
    visible: true,
    pointCloud: {
      points: evaluation.particles.map((particle) => ({
        co: particle.position,
        radius: Math.max(0.001, particle.size),
        color: emitter?.color ?? '#ffffff',
      })),
      attributes: [
        {
          name: 'velocity',
          type: 'vector',
          values: evaluation.particles.map((particle) => particle.velocity),
        },
        {
          name: 'age',
          type: 'float',
          values: evaluation.particles.map((particle) => particle.age),
        },
        {
          name: 'lifetime',
          type: 'float',
          values: evaluation.particles.map((particle) => particle.lifetime),
        },
      ],
      displaySize: 1,
      showRadius: true,
    },
  };
  document.objects.push(object);
  return {
    system,
    createdObjectId: object.id,
    evaluation,
    message: `Converted ${evaluation.particles.length} particles to point cloud ${object.name}`,
  };
}

/** Part 1 of 3 — split from ../particles.ts; entry re-exports all parts. */
import { hash01 } from '../geometry-nodes';
import { faceNormal } from '../mesh-geometry';
import { primitiveMesh } from '../primitive-mesh';
import type {
  BlenderMesh,
  BlenderObject,
  BlenderParticleSettings,
  BlenderParticleSystem,
  BlenderParticleType,
  BlenderSceneDocument,
  Vec3,
} from '../scene-types';

export const PARTICLE_PARENT_CAP = 20000;
export const PARTICLE_CHILD_CAP = 50000;
export const FPS = 24;
export const GRAVITY: Vec3 = [0, -9.81, 0];

export function defaultParticleSettings(type: BlenderParticleType): BlenderParticleSettings {
  return {
    count: 1000,
    frameStart: 1,
    frameEnd: type === 'hair' ? 1 : 200,
    lifetime: 50,
    lifetimeRandom: 0,
    emitFrom: 'faces',
    distribution: 'jittered',
    velocityNormal: type === 'hair' ? 0 : 1,
    velocityTangent: 0,
    velocityObject: 0,
    velocityRandom: 0,
    physicsType: 'newtonian',
    mass: 1,
    drag: 0,
    damping: 0,
    brownian: 0,
    gravityWeight: 1,
    subframes: 1,
    renderType: type === 'hair' ? 'path' : 'halo',
    size: 0.05,
    scaleRandom: 0,
    rotation: 0,
    materialSlot: 0,
    childrenType: 'none',
    childrenDisplay: 10,
    childrenRender: 100,
    clump: 0,
    roughness: 0,
    kink: 'none',
    kinkAmount: 1,
    kinkFrequency: 2,
    hairLength: 1,
    hairSegments: 5,
    hairSteps: 3,
    rootRadius: 0.01,
    tipRadius: 0.005,
    closeTip: false,
    dynamicsMass: 0.3,
    dynamicsStiffness: 0.5,
    dynamicsDamping: 0.5,
    pinGoal: 0,
  };
}

export const clamp = (value: number, min: number, max: number, fallback: number): number =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

export type ParticleSettingsPatch = {
  [K in keyof BlenderParticleSettings]?: BlenderParticleSettings[K] | undefined;
};

export function normalizeSettings(
  raw: ParticleSettingsPatch | undefined,
  type: BlenderParticleType,
): BlenderParticleSettings {
  const d = defaultParticleSettings(type);
  const defined = Object.fromEntries(
    Object.entries(raw ?? {}).filter(([, value]) => value !== undefined),
  );
  const s = { ...d, ...defined } as BlenderParticleSettings;
  const pick = <T extends string>(value: T, allowed: readonly T[], fallback: T): T =>
    allowed.includes(value) ? value : fallback;
  return {
    count: Math.round(clamp(s.count, 0, PARTICLE_PARENT_CAP, d.count)),
    frameStart: clamp(s.frameStart, -10000, 100000, d.frameStart),
    frameEnd: clamp(s.frameEnd, -10000, 100000, d.frameEnd),
    lifetime: clamp(s.lifetime, 1, 100000, d.lifetime),
    lifetimeRandom: clamp(s.lifetimeRandom, 0, 1, 0),
    emitFrom: pick(s.emitFrom, ['faces', 'verts', 'volume'] as const, d.emitFrom),
    distribution: pick(s.distribution, ['jittered', 'random', 'grid'] as const, d.distribution),
    velocityNormal: clamp(s.velocityNormal, -1000, 1000, d.velocityNormal),
    velocityTangent: clamp(s.velocityTangent, -1000, 1000, 0),
    velocityObject: clamp(s.velocityObject, -1000, 1000, 0),
    velocityRandom: clamp(s.velocityRandom, 0, 1000, 0),
    physicsType: pick(
      s.physicsType,
      ['newtonian', 'keyed', 'boids', 'fluid', 'none'] as const,
      'newtonian',
    ),
    mass: clamp(s.mass, 0.001, 10000, 1),
    drag: clamp(s.drag, 0, 10, 0),
    damping: clamp(s.damping, 0, 1, 0),
    brownian: clamp(s.brownian, 0, 100, 0),
    gravityWeight: clamp(s.gravityWeight, -10, 10, 1),
    subframes: Math.round(clamp(s.subframes, 1, 100, 1)),
    renderType: pick(
      s.renderType,
      ['halo', 'line', 'path', 'object', 'collection', 'none'] as const,
      d.renderType,
    ),
    size: clamp(s.size, 0, 100, d.size),
    scaleRandom: clamp(s.scaleRandom, 0, 1, 0),
    rotation: clamp(s.rotation, -Math.PI * 8, Math.PI * 8, 0),
    materialSlot: Math.round(clamp(s.materialSlot, 0, 1024, 0)),
    ...(typeof s.instanceObjectId === 'string' && s.instanceObjectId
      ? { instanceObjectId: s.instanceObjectId.slice(0, 100) }
      : {}),
    ...(typeof s.instanceCollection === 'string' && s.instanceCollection
      ? { instanceCollection: s.instanceCollection.slice(0, 200) }
      : {}),
    childrenType: pick(s.childrenType, ['none', 'simple', 'interpolated'] as const, 'none'),
    childrenDisplay: Math.round(clamp(s.childrenDisplay, 0, 1000, 10)),
    childrenRender: Math.round(clamp(s.childrenRender, 0, 10000, 100)),
    clump: clamp(s.clump, -1, 1, 0),
    roughness: clamp(s.roughness, 0, 10, 0),
    kink: pick(s.kink, ['none', 'curl', 'radial', 'wave', 'braid', 'spiral'] as const, 'none'),
    kinkAmount: clamp(s.kinkAmount, 0, 100, 1),
    kinkFrequency: clamp(s.kinkFrequency, 0, 100, 2),
    hairLength: clamp(s.hairLength, 0, 1000, 1),
    hairSegments: Math.round(clamp(s.hairSegments, 1, 64, 5)),
    hairSteps: Math.round(clamp(s.hairSteps, 1, 32, 3)),
    rootRadius: clamp(s.rootRadius, 0, 10, 0.01),
    tipRadius: clamp(s.tipRadius, 0, 10, 0.005),
    closeTip: s.closeTip === true,
    dynamicsMass: clamp(s.dynamicsMass, 0, 100, 0.3),
    dynamicsStiffness: clamp(s.dynamicsStiffness, 0, 1, 0.5),
    dynamicsDamping: clamp(s.dynamicsDamping, 0, 1, 0.5),
    pinGoal: clamp(s.pinGoal, 0, 1, 0),
    ...(typeof s.densityGroup === 'string' && s.densityGroup
      ? { densityGroup: s.densityGroup.slice(0, 200) }
      : {}),
    ...(typeof s.lengthGroup === 'string' && s.lengthGroup
      ? { lengthGroup: s.lengthGroup.slice(0, 200) }
      : {}),
  };
}

export let idCounter = 0;
export function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

export function normalizeParticleSystems(document: BlenderSceneDocument): void {
  const raw = Array.isArray(document.particleSystems) ? document.particleSystems : [];
  const objectIds = new Set(document.objects.map((object) => object.id));
  const seen = new Set<string>();
  document.particleSystems = raw
    .filter(
      (system) =>
        system &&
        typeof system.id === 'string' &&
        typeof system.objectId === 'string' &&
        objectIds.has(system.objectId),
    )
    .slice(0, 512)
    .map((system) => {
      let id = system.id;
      while (seen.has(id)) id = nextId('particles');
      seen.add(id);
      const type: BlenderParticleType = system.type === 'hair' ? 'hair' : 'emitter';
      const settings = normalizeSettings(system.settings, type);
      const groom = system.groom
        ? {
            lengthScale: (Array.isArray(system.groom.lengthScale) ? system.groom.lengthScale : [])
              .slice(0, PARTICLE_PARENT_CAP)
              .map((value) => clamp(value, 0, 16, 1)),
            offsets: (Array.isArray(system.groom.offsets) ? system.groom.offsets : [])
              .slice(0, PARTICLE_PARENT_CAP)
              .map(
                (offset): Vec3 => [
                  clamp(offset?.[0] ?? 0, -1000, 1000, 0),
                  clamp(offset?.[1] ?? 0, -1000, 1000, 0),
                  clamp(offset?.[2] ?? 0, -1000, 1000, 0),
                ],
              ),
          }
        : undefined;
      // Mutate in place so held references (panel, operators) stay live.
      Object.assign(system, {
        id,
        objectId: system.objectId,
        name: (typeof system.name === 'string' && system.name.slice(0, 200)) || 'ParticleSystem',
        type,
        seed: Math.round(clamp(system.seed, -1000000, 1000000, 0)),
        showViewport: system.showViewport !== false,
        showRender: system.showRender !== false,
        settings,
        ...(groom && (groom.lengthScale.length || groom.offsets.length) ? { groom } : {}),
        ...(system.cache
          ? {
              cache: {
                baked: system.cache.baked === true,
                frameStart: clamp(system.cache.frameStart, -10000, 100000, settings.frameStart),
                frameEnd: clamp(system.cache.frameEnd, -10000, 100000, settings.frameEnd),
                frames: (Array.isArray(system.cache.frames) ? system.cache.frames : [])
                  .slice(0, 10000)
                  .map((value) => Math.max(0, Math.round(clamp(value, 0, 1e9, 0)))),
              },
            }
          : {}),
      });
      if (!groom || (!groom.lengthScale.length && !groom.offsets.length)) delete system.groom;
      return system;
    });
}

export const PARTICLE_CATALOGUE = {
  types: ['emitter', 'hair'],
  emitFrom: ['faces', 'verts', 'volume'],
  distributions: ['jittered', 'random', 'grid'],
  physicsTypes: ['newtonian', 'keyed', 'boids', 'fluid', 'none'],
  renderTypes: ['halo', 'line', 'path', 'object', 'collection', 'none'],
  childrenTypes: ['none', 'simple', 'interpolated'],
  kinks: ['none', 'curl', 'radial', 'wave', 'braid', 'spiral'],
  groomBrushes: ['comb', 'length', 'puff', 'cut', 'smooth'],
  parentCap: PARTICLE_PARENT_CAP,
  childCap: PARTICLE_CHILD_CAP,
} as const;

// --- vector helpers -------------------------------------------------------
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec3, factor: number): Vec3 => [
  a[0] * factor,
  a[1] * factor,
  a[2] * factor,
];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const length = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
export const normalize = (a: Vec3, fallback: Vec3 = [0, 1, 0]): Vec3 => {
  const len = length(a);
  return len > 1e-9 ? scale(a, 1 / len) : [...fallback];
};
export const lerpVec = (a: Vec3, b: Vec3, t: number): Vec3 => add(a, scale(sub(b, a), t));

export function tangentOf(normal: Vec3): Vec3 {
  const helper: Vec3 = Math.abs(normal[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  return normalize(cross(normal, helper), [1, 0, 0]);
}

export function rotateEuler(vector: Vec3, rotation: Vec3): Vec3 {
  const [rx, ry, rz] = rotation;
  let [x, y, z] = vector;
  [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
  [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
  [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
  return [x, y, z];
}

export function meshForParticleObject(object: BlenderObject): BlenderMesh | null {
  if (object.mesh) return object.mesh;
  if (object.kind === 'primitive' && object.primitive) return primitiveMesh(object.primitive);
  return null;
}

export interface EmissionSample {
  position: Vec3;
  normal: Vec3;
  densityWeight: number;
  lengthWeight: number;
}

export function vertexGroupWeights(mesh: BlenderMesh, name: string | undefined): number[] | null {
  if (!name) return null;
  const group = mesh.paint?.vertexGroups.find((candidate) => candidate.name === name);
  return group ? group.weights : null;
}

export function sampleEmission(
  mesh: BlenderMesh,
  system: BlenderParticleSystem,
  index: number,
): EmissionSample {
  const { settings, seed } = system;
  const density = vertexGroupWeights(mesh, settings.densityGroup);
  const lengthGroup = vertexGroupWeights(mesh, settings.lengthGroup);
  const weightAt = (weights: number[] | null, vertex: number): number =>
    weights ? clamp(weights[vertex] ?? 0, 0, 1, 0) : 1;
  let u = hash01(seed, index, 1);
  let v = hash01(seed, index, 2);
  if (settings.distribution === 'grid') {
    u = Math.floor(u * 8) / 8 + 1 / 16;
    v = Math.floor(v * 8) / 8 + 1 / 16;
  } else if (settings.distribution === 'jittered') {
    u = (u + (index % 97) / 97) % 1;
    v = (v + ((index * 31) % 89) / 89) % 1;
  }

  if (settings.emitFrom === 'verts' && mesh.vertices.length) {
    const vertex =
      settings.distribution === 'random'
        ? Math.floor(hash01(seed, index, 3) * mesh.vertices.length) % mesh.vertices.length
        : index % mesh.vertices.length;
    const normals = vertexNormals(mesh);
    return {
      position: [...(mesh.vertices[vertex] as Vec3)],
      normal: normals[vertex] ?? [0, 1, 0],
      densityWeight: weightAt(density, vertex),
      lengthWeight: weightAt(lengthGroup, vertex),
    };
  }

  if (settings.emitFrom === 'volume' || !mesh.faces.length) {
    const bounds = meshBounds(mesh);
    return {
      position: [
        bounds.min[0] + u * (bounds.max[0] - bounds.min[0]),
        bounds.min[1] + v * (bounds.max[1] - bounds.min[1]),
        bounds.min[2] + hash01(seed, index, 4) * (bounds.max[2] - bounds.min[2]),
      ],
      normal: [0, 1, 0],
      densityWeight: 1,
      lengthWeight: 1,
    };
  }

  // Area-weighted face sampling over fan triangles.
  const triangles = fanTriangles(mesh);
  const totalArea = triangles.reduce((sum, tri) => sum + tri.area, 0) || 1;
  let target = hash01(seed, index, 5) * totalArea;
  let tri = triangles[triangles.length - 1] as (typeof triangles)[number];
  for (const candidate of triangles) {
    target -= candidate.area;
    if (target <= 0) {
      tri = candidate;
      break;
    }
  }
  const rootU = Math.sqrt(u);
  const bary: Vec3 = [1 - rootU, rootU * (1 - v), rootU * v];
  const position = add(
    add(scale(mesh.vertices[tri.a] as Vec3, bary[0]), scale(mesh.vertices[tri.b] as Vec3, bary[1])),
    scale(mesh.vertices[tri.c] as Vec3, bary[2]),
  );
  const weighted = (weights: number[] | null): number =>
    weights
      ? bary[0] * weightAt(weights, tri.a) +
        bary[1] * weightAt(weights, tri.b) +
        bary[2] * weightAt(weights, tri.c)
      : 1;
  return {
    position,
    normal: faceNormal(mesh, mesh.faces[tri.face] as number[]),
    densityWeight: weighted(density),
    lengthWeight: weighted(lengthGroup),
  };
}

export const triangleCache = new WeakMap<
  BlenderMesh,
  Array<{ a: number; b: number; c: number; face: number; area: number }>
>();
export function fanTriangles(mesh: BlenderMesh) {
  const cached = triangleCache.get(mesh);
  if (cached) return cached;
  const triangles: Array<{ a: number; b: number; c: number; face: number; area: number }> = [];
  mesh.faces.forEach((face, faceIndex) => {
    for (let i = 1; i + 1 < face.length; i++) {
      const a = face[0] as number;
      const b = face[i] as number;
      const c = face[i + 1] as number;
      const area =
        length(
          cross(
            sub(mesh.vertices[b] as Vec3, mesh.vertices[a] as Vec3),
            sub(mesh.vertices[c] as Vec3, mesh.vertices[a] as Vec3),
          ),
        ) / 2;
      triangles.push({ a, b, c, face: faceIndex, area });
    }
  });
  triangleCache.set(mesh, triangles);
  return triangles;
}

export const normalCache = new WeakMap<BlenderMesh, Vec3[]>();
export function vertexNormals(mesh: BlenderMesh): Vec3[] {
  const cached = normalCache.get(mesh);
  if (cached) return cached;
  const normals: Vec3[] = mesh.vertices.map(() => [0, 0, 0]);
  for (const face of mesh.faces) {
    const normal = faceNormal(mesh, face);
    for (const vertex of face) {
      const current = normals[vertex] as Vec3;
      normals[vertex] = add(current, normal);
    }
  }
  const result = normals.map((normal) => normalize(normal));
  normalCache.set(mesh, result);
  return result;
}

export function meshBounds(mesh: BlenderMesh): { min: Vec3; max: Vec3 } {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const vertex of mesh.vertices) {
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis] as number, vertex[axis] as number);
      max[axis] = Math.max(max[axis] as number, vertex[axis] as number);
    }
  }
  if (!mesh.vertices.length) return { min: [-0.5, -0.5, -0.5], max: [0.5, 0.5, 0.5] };
  return { min, max };
}

export interface EvaluatedParticle {
  index: number;
  position: Vec3;
  velocity: Vec3;
  age: number;
  lifetime: number;
  size: number;
  rotation: number;
  child: boolean;
  parentIndex: number;
}

export interface EvaluatedStrand {
  index: number;
  root: Vec3;
  points: Vec3[];
  rootRadius: number;
  tipRadius: number;
  child: boolean;
  parentIndex: number;
}

export interface ParticleEvaluation {
  systemId: string;
  type: BlenderParticleType;
  frame: number;
  parentCount: number;
  aliveCount: number;
  bornCount: number;
  deadCount: number;
  childCount: number;
  strandCount: number;
  meanVelocity: Vec3;
  bounds: { min: Vec3; max: Vec3 } | null;
  particles: EvaluatedParticle[];
  strands: EvaluatedStrand[];
  warnings: string[];
}

export function birthFrame(system: BlenderParticleSystem, index: number): number {
  const { settings } = system;
  if (system.type === 'hair') return settings.frameStart;
  const span = settings.frameEnd - settings.frameStart;
  if (span <= 0 || settings.count <= 1) return settings.frameStart;
  return settings.frameStart + ((index + 0.5) / settings.count) * span;
}

export function particleLifetime(system: BlenderParticleSystem, index: number): number {
  const { settings } = system;
  return Math.max(
    1,
    settings.lifetime * (1 - settings.lifetimeRandom * hash01(system.seed, index, 6)),
  );
}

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

export function integrate(
  system: BlenderParticleSystem,
  sample: EmissionSample,
  velocity: Vec3,
  index: number,
  ageFrames: number,
): { position: Vec3; velocity: Vec3 } {
  const { settings, seed } = system;
  let position = [...sample.position] as Vec3;
  let current = [...velocity] as Vec3;
  const steps = Math.min(20000, Math.max(0, Math.floor(ageFrames * settings.subframes)));
  const dt = 1 / (FPS * settings.subframes);
  const acceleration = scale(GRAVITY, (settings.gravityWeight * 1) / settings.mass);
  for (let step = 0; step < steps; step++) {
    current = add(current, scale(acceleration, dt));
    if (settings.brownian) {
      const jitter: Vec3 = [
        hash01(seed, index * 131 + step, 11) * 2 - 1,
        hash01(seed, index * 131 + step, 12) * 2 - 1,
        hash01(seed, index * 131 + step, 13) * 2 - 1,
      ];
      current = add(current, scale(jitter, settings.brownian * Math.sqrt(dt)));
    }
    const decay = Math.exp(-settings.drag * dt) * Math.max(0, 1 - settings.damping * dt * FPS);
    current = scale(current, decay);
    position = add(position, scale(current, dt));
  }
  // Fractional remainder of the final frame.
  const remainder = (ageFrames * settings.subframes - steps) / settings.subframes;
  if (remainder > 0) position = add(position, scale(current, remainder / FPS));
  return { position, velocity: current };
}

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

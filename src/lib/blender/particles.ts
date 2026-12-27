import { hash01 } from './geometry-nodes';
import { faceNormal } from './mesh-geometry';
import { primitiveMesh } from './primitive-mesh';
import type {
  BlenderMesh,
  BlenderObject,
  BlenderParticleSettings,
  BlenderParticleSystem,
  BlenderParticleType,
  BlenderSceneDocument,
  Vec3,
} from './scene-types';

/** Particles & Hair engine (slice 28, parity §10). Pure +
 * deterministic: server evaluation is authoritative, the client runs
 * the same code as viewport echo. Contract:
 * docs/plans/blender-particles.md. */

export const PARTICLE_PARENT_CAP = 20000;
export const PARTICLE_CHILD_CAP = 50000;
const FPS = 24;
const GRAVITY: Vec3 = [0, -9.81, 0];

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

const clamp = (value: number, min: number, max: number, fallback: number): number =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

export type ParticleSettingsPatch = {
  [K in keyof BlenderParticleSettings]?: BlenderParticleSettings[K] | undefined;
};

function normalizeSettings(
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

let idCounter = 0;
function nextId(prefix: string): string {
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

export function particleSystemsForObject(
  document: BlenderSceneDocument,
  objectId: string,
): BlenderParticleSystem[] {
  normalizeParticleSystems(document);
  return (document.particleSystems ?? []).filter((system) => system.objectId === objectId);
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
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: Vec3, factor: number): Vec3 => [a[0] * factor, a[1] * factor, a[2] * factor];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const length = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
const normalize = (a: Vec3, fallback: Vec3 = [0, 1, 0]): Vec3 => {
  const len = length(a);
  return len > 1e-9 ? scale(a, 1 / len) : [...fallback];
};
const lerpVec = (a: Vec3, b: Vec3, t: number): Vec3 => add(a, scale(sub(b, a), t));

function tangentOf(normal: Vec3): Vec3 {
  const helper: Vec3 = Math.abs(normal[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  return normalize(cross(normal, helper), [1, 0, 0]);
}

function rotateEuler(vector: Vec3, rotation: Vec3): Vec3 {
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

interface EmissionSample {
  position: Vec3;
  normal: Vec3;
  densityWeight: number;
  lengthWeight: number;
}

function vertexGroupWeights(mesh: BlenderMesh, name: string | undefined): number[] | null {
  if (!name) return null;
  const group = mesh.paint?.vertexGroups.find((candidate) => candidate.name === name);
  return group ? group.weights : null;
}

function sampleEmission(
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

const triangleCache = new WeakMap<
  BlenderMesh,
  Array<{ a: number; b: number; c: number; face: number; area: number }>
>();
function fanTriangles(mesh: BlenderMesh) {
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

const normalCache = new WeakMap<BlenderMesh, Vec3[]>();
function vertexNormals(mesh: BlenderMesh): Vec3[] {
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

function meshBounds(mesh: BlenderMesh): { min: Vec3; max: Vec3 } {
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

function birthFrame(system: BlenderParticleSystem, index: number): number {
  const { settings } = system;
  if (system.type === 'hair') return settings.frameStart;
  const span = settings.frameEnd - settings.frameStart;
  if (span <= 0 || settings.count <= 1) return settings.frameStart;
  return settings.frameStart + ((index + 0.5) / settings.count) * span;
}

function particleLifetime(system: BlenderParticleSystem, index: number): number {
  const { settings } = system;
  return Math.max(
    1,
    settings.lifetime * (1 - settings.lifetimeRandom * hash01(system.seed, index, 6)),
  );
}

function initialVelocity(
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

function integrate(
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

function kinkOffset(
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

function strandPoints(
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

function uniqueSystemName(document: BlenderSceneDocument, base: string): string {
  const names = new Set((document.particleSystems ?? []).map((system) => system.name));
  if (!names.has(base)) return base;
  let i = 1;
  while (names.has(`${base}.${String(i).padStart(3, '0')}`)) i += 1;
  return `${base}.${String(i).padStart(3, '0')}`;
}

function requireSystem(
  document: BlenderSceneDocument,
  options: ParticleOperatorOptions,
): BlenderParticleSystem {
  const system = (document.particleSystems ?? []).find(
    (candidate) => candidate.id === options.systemId,
  );
  if (!system) throw new Error('Particle system not found');
  return system;
}

function applyGroomBrush(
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

function convertHairToCurves(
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

function convertEmitterToPointCloud(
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

export function applyParticleOperator(
  document: BlenderSceneDocument,
  operator: ParticleOperator,
  options: ParticleOperatorOptions = {},
): ParticleOperatorResult {
  normalizeParticleSystems(document);
  const systems = document.particleSystems as BlenderParticleSystem[];
  switch (operator) {
    case 'add': {
      const object = document.objects.find((candidate) => candidate.id === options.objectId);
      if (!object) throw new Error('Emitter object not found');
      if (!meshForParticleObject(object)) {
        throw new Error('Particle systems need a mesh or primitive emitter object');
      }
      const type = options.type === 'hair' ? 'hair' : 'emitter';
      const system: BlenderParticleSystem = {
        id: nextId('particles'),
        objectId: object.id,
        name: uniqueSystemName(
          document,
          options.name?.trim() || (type === 'hair' ? 'Hair' : 'ParticleSystem'),
        ),
        type,
        seed: Math.round(options.seed ?? 0),
        showViewport: true,
        showRender: true,
        settings: normalizeSettings(options.settings, type),
      };
      systems.push(system);
      return { system, message: `Added ${type} particle system ${system.name}` };
    }
    case 'remove': {
      const system = requireSystem(document, options);
      document.particleSystems = systems.filter((candidate) => candidate.id !== system.id);
      return { message: `Removed particle system ${system.name}` };
    }
    case 'duplicate': {
      const source = requireSystem(document, options);
      const copy: BlenderParticleSystem = {
        ...structuredClone(source),
        id: nextId('particles'),
        name: uniqueSystemName(document, source.name),
      };
      systems.push(copy);
      return { system: copy, message: `Duplicated particle system as ${copy.name}` };
    }
    case 'copyToSelected': {
      const source = requireSystem(document, options);
      const targets = (options.targetObjectIds ?? []).filter(
        (id) => id !== source.objectId && document.objects.some((object) => object.id === id),
      );
      if (!targets.length) throw new Error('No target objects to copy the particle system to');
      for (const targetId of targets) {
        systems.push({
          ...structuredClone(source),
          id: nextId('particles'),
          objectId: targetId,
          name: uniqueSystemName(document, source.name),
        });
      }
      return { message: `Copied ${source.name} to ${targets.length} object(s)` };
    }
    case 'rename': {
      const system = requireSystem(document, options);
      if (!options.name?.trim()) throw new Error('A name is required');
      system.name = uniqueSystemName(
        { ...document, particleSystems: systems.filter((s) => s.id !== system.id) },
        options.name.trim().slice(0, 200),
      );
      return { system, message: `Renamed particle system to ${system.name}` };
    }
    case 'setType': {
      const system = requireSystem(document, options);
      system.type = options.type === 'hair' ? 'hair' : 'emitter';
      system.settings = normalizeSettings(
        { ...defaultParticleSettings(system.type), ...system.settings },
        system.type,
      );
      if (system.type === 'emitter') delete system.groom;
      return { system, message: `${system.name} is now a ${system.type} system` };
    }
    case 'updateSettings': {
      const system = requireSystem(document, options);
      system.settings = normalizeSettings(
        { ...system.settings, ...(options.settings ?? {}) },
        system.type,
      );
      return { system, message: `Updated ${system.name} settings` };
    }
    case 'setSeed': {
      const system = requireSystem(document, options);
      system.seed = Math.round(clamp(options.seed ?? 0, -1000000, 1000000, 0));
      return { system, message: `${system.name} seed ${system.seed}` };
    }
    case 'toggleViewport': {
      const system = requireSystem(document, options);
      system.showViewport = !system.showViewport;
      return {
        system,
        message: `${system.name} viewport ${system.showViewport ? 'shown' : 'hidden'}`,
      };
    }
    case 'toggleRender': {
      const system = requireSystem(document, options);
      system.showRender = !system.showRender;
      return { system, message: `${system.name} render ${system.showRender ? 'shown' : 'hidden'}` };
    }
    case 'bake': {
      const system = requireSystem(document, options);
      const start = Math.floor(system.settings.frameStart);
      const end = Math.min(
        Math.ceil(
          Math.max(system.settings.frameEnd, system.settings.frameStart + system.settings.lifetime),
        ),
        start + 999,
      );
      const frames: number[] = [];
      for (let frame = start; frame <= end; frame++) {
        frames.push(
          evaluateParticleSystem(document, system, frame, { children: 'none' }).aliveCount,
        );
      }
      system.cache = { baked: true, frameStart: start, frameEnd: end, frames };
      return {
        system,
        message: `Baked ${system.name}: ${frames.length} frames (${start}–${end}), peak ${Math.max(0, ...frames)} alive`,
      };
    }
    case 'freeBake': {
      const system = requireSystem(document, options);
      delete system.cache;
      return { system, message: `Freed bake cache for ${system.name}` };
    }
    case 'groom': {
      const system = requireSystem(document, options);
      return { system, message: applyGroomBrush(document, system, options) };
    }
    case 'clearGroom': {
      const system = requireSystem(document, options);
      delete system.groom;
      return { system, message: `Cleared grooming on ${system.name}` };
    }
    case 'convertToCurves':
      return convertHairToCurves(document, requireSystem(document, options), options);
    case 'convertToPointCloud':
      return convertEmitterToPointCloud(document, requireSystem(document, options), options);
    default:
      throw new Error(`Unknown particle operator ${operator as string}`);
  }
}

function uniqueObjectName(document: BlenderSceneDocument, base: string): string {
  const names = new Set(document.objects.map((object) => object.name));
  if (!names.has(base)) return base;
  let i = 1;
  while (names.has(`${base}.${String(i).padStart(3, '0')}`)) i += 1;
  return `${base}.${String(i).padStart(3, '0')}`;
}

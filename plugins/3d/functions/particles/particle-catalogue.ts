import type {
  BlenderMesh,
  BlenderParticleSettings,
  BlenderParticleType,
  Vec3,
} from '../scene-types';

export const PARTICLE_PARENT_CAP = 20000;

export const PARTICLE_CHILD_CAP = 50000;

export const FPS = 24;

export const GRAVITY: Vec3 = [0, -9.81, 0];

export type ParticleSettingsPatch = {
  [K in keyof BlenderParticleSettings]?: BlenderParticleSettings[K] | undefined;
};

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

export interface EmissionSample {
  position: Vec3;
  normal: Vec3;
  densityWeight: number;
  lengthWeight: number;
}

export const triangleCache = new WeakMap<
  BlenderMesh,
  Array<{ a: number; b: number; c: number; face: number; area: number }>
>();

export const normalCache = new WeakMap<BlenderMesh, Vec3[]>();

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

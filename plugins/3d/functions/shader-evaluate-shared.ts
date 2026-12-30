import type {
  BlenderImage,
  BlenderPrincipledBsdf,
  BlenderShaderNodeTree,
  Vec2,
  Vec3,
} from './scene-types';

export type ShaderRayType =
  'camera' | 'shadow' | 'diffuse' | 'glossy' | 'reflection' | 'transmission' | 'singular';

export interface ShaderSample {
  uv?: Vec2 | undefined;
  position?: Vec3 | undefined;
  normal?: Vec3 | undefined;
  view?: Vec3 | undefined;
  vertexColor?: Vec3 | undefined;
  objectColor?: Vec3 | undefined;
  attributes?: Record<string, Vec3> | undefined;
  time?: number | undefined;
  /** Distance to the light (Light Falloff, slice 26). */
  distance?: number | undefined;
  /** Ray classification for the Light Path node (slice 26). */
  rayType?: ShaderRayType | undefined;
  rayLength?: number | undefined;
  rayDepth?: number | undefined;
  diffuseDepth?: number | undefined;
  glossyDepth?: number | undefined;
  transparentDepth?: number | undefined;
  transmissionDepth?: number | undefined;
}

export interface ShaderClosure {
  baseColor: Vec3;
  metallic: number;
  roughness: number;
  ior: number;
  alpha: number;
  transmissionWeight: number;
  emissionColor: Vec3;
  emissionStrength: number;
  subsurfaceWeight: number;
  sheenWeight: number;
  coatWeight: number;
  volumeColor: Vec3;
  volumeDensity: number;
  weight: number;
}

export interface ShaderEvaluation {
  principled: BlenderPrincipledBsdf;
  closure: ShaderClosure;
  displacement: number;
  volumeDensity: number;
  volumeColor: Vec3;
  nodeCount: number;
  linkCount: number;
}

export type Value =
  | { kind: 'float'; value: number }
  | { kind: 'color'; value: Vec3 }
  | { kind: 'vector'; value: Vec3 }
  | { kind: 'shader'; value: ShaderClosure };

export interface Context {
  images: BlenderImage[];
  tree: BlenderShaderNodeTree;
  sample: { [K in keyof ShaderSample]-?: NonNullable<ShaderSample[K]> };
  principled: BlenderPrincipledBsdf;
  cache: Map<string, Map<string, Value>>;
  visiting: Set<string>;
}

/** Per-node socket accessors handed to the section handlers. */
export interface NodeEvalHelpers {
  fl(name: string, fallback?: number): number;
  col(name: string, fallback?: Vec3): Vec3;
  vec(name: string, fallback?: Vec3): Vec3;
  shaderIn(name: string): ShaderClosure;
  put(name: string, value: Value): void;
  putF(name: string, value: number): void;
  putC(name: string, value: Vec3): void;
  putV(name: string, value: Vec3): void;
  putS(closure: ShaderClosure): void;
  base: ShaderClosure;
  texVector(name?: string): Vec3;
  input(name: string): Value | undefined;
}

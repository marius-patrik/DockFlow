import type {
  BlenderImage,
  BlenderPrincipledBsdf,
  BlenderShaderNodeTree,
  Vec2,
  Vec3,
} from './scene-types';

/** Shared types and math for shader graph evaluation
 * (see shader-evaluate.ts). */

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

export const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const normalize3 = (a: Vec3): Vec3 => {
  const len = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
};
export const luminance = (c: Vec3) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

export function hash3(x: number, y: number, z: number): number {
  let h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  h = h - Math.floor(h);
  return h;
}
export function valueNoise(p: Vec3): number {
  const xi = Math.floor(p[0]);
  const yi = Math.floor(p[1]);
  const zi = Math.floor(p[2]);
  const xf = p[0] - xi;
  const yf = p[1] - yi;
  const zf = p[2] - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const w = zf * zf * (3 - 2 * zf);
  const corner = (dx: number, dy: number, dz: number) => hash3(xi + dx, yi + dy, zi + dz);
  return lerp(
    lerp(lerp(corner(0, 0, 0), corner(1, 0, 0), u), lerp(corner(0, 1, 0), corner(1, 1, 0), u), v),
    lerp(lerp(corner(0, 0, 1), corner(1, 0, 1), u), lerp(corner(0, 1, 1), corner(1, 1, 1), u), v),
    w,
  );
}
export function fbm(p: Vec3, detail: number, roughness: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  const octaves = Math.max(1, Math.min(8, Math.round(detail) + 1));
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise([p[0] * freq, p[1] * freq, p[2] * freq]);
    norm += amp;
    amp *= clamp(roughness, 0.05, 1);
    freq *= 2;
  }
  return sum / norm;
}

export function defaultClosure(p: BlenderPrincipledBsdf): ShaderClosure {
  return {
    baseColor: p.baseColor,
    metallic: p.metallic,
    roughness: p.roughness,
    ior: p.ior,
    alpha: p.alpha,
    transmissionWeight: p.transmissionWeight,
    emissionColor: p.emissionColor,
    emissionStrength: p.emissionStrength,
    subsurfaceWeight: p.subsurfaceWeight,
    sheenWeight: p.sheenWeight,
    coatWeight: p.coatWeight,
    volumeColor: [0.5, 0.5, 0.5],
    volumeDensity: 0,
    weight: 1,
  };
}

export function blendClosures(a: ShaderClosure, b: ShaderClosure, fac: number): ShaderClosure {
  const t = clamp(fac);
  const num = (x: number, y: number) => lerp(x, y, t);
  return {
    baseColor: mix3(a.baseColor, b.baseColor, t),
    metallic: num(a.metallic, b.metallic),
    roughness: num(a.roughness, b.roughness),
    ior: num(a.ior, b.ior),
    alpha: num(a.alpha, b.alpha),
    transmissionWeight: num(a.transmissionWeight, b.transmissionWeight),
    emissionColor: mix3(a.emissionColor, b.emissionColor, t),
    emissionStrength: num(a.emissionStrength, b.emissionStrength),
    subsurfaceWeight: num(a.subsurfaceWeight, b.subsurfaceWeight),
    sheenWeight: num(a.sheenWeight, b.sheenWeight),
    coatWeight: num(a.coatWeight, b.coatWeight),
    volumeColor: mix3(a.volumeColor, b.volumeColor, t),
    volumeDensity: num(a.volumeDensity, b.volumeDensity),
    weight: num(a.weight, b.weight),
  };
}

export interface Context {
  images: BlenderImage[];
  tree: BlenderShaderNodeTree;
  sample: { [K in keyof ShaderSample]-?: NonNullable<ShaderSample[K]> };
  principled: BlenderPrincipledBsdf;
  cache: Map<string, Map<string, Value>>;
  visiting: Set<string>;
}

export function asFloat(value: Value | undefined, fallback: number): number {
  if (!value) return fallback;
  if (value.kind === 'float') return value.value;
  if (value.kind === 'color' || value.kind === 'vector') return luminance(value.value);
  return fallback;
}
export function asColor(value: Value | undefined, fallback: Vec3): Vec3 {
  if (!value) return fallback;
  if (value.kind === 'color' || value.kind === 'vector') return value.value;
  if (value.kind === 'float') return [value.value, value.value, value.value];
  return fallback;
}
export function asVector(value: Value | undefined, fallback: Vec3): Vec3 {
  return asColor(value, fallback);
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

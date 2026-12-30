import type { CadDesign } from '../cad-types';
import type { CadRenderScene } from './render-types';

const env = (
  id: string,
  name: string,
  skyTop: [number, number, number],
  skyHorizon: [number, number, number],
  ground: [number, number, number],
  keyDirection: [number, number, number],
  keyColor: [number, number, number],
  keyIntensity: number,
  ambient: number,
): CadRenderEnvironment => ({
  id,
  name,
  skyTop,
  skyHorizon,
  ground,
  keyDirection,
  keyColor,
  keyIntensity,
  ambient,
});

export interface CadRenderEnvironment {
  id: string;
  name: string;
  skyTop: [number, number, number];
  skyHorizon: [number, number, number];
  ground: [number, number, number];
  keyDirection: [number, number, number];
  keyColor: [number, number, number];
  keyIntensity: number;
  ambient: number;
}

export const RENDER_ENVIRONMENTS: [CadRenderEnvironment, ...CadRenderEnvironment[]] = [
  env(
    'studio',
    'Studio softbox',
    [0.32, 0.34, 0.38],
    [0.72, 0.73, 0.75],
    [0.45, 0.45, 0.46],
    [0.5, -0.4, 0.75],
    [1, 0.98, 0.94],
    1.15,
    0.55,
  ),
  env(
    'outdoor',
    'Outdoor daylight',
    [0.25, 0.45, 0.85],
    [0.75, 0.85, 0.95],
    [0.35, 0.42, 0.3],
    [0.6, -0.3, 0.8],
    [1, 0.96, 0.88],
    1.5,
    0.5,
  ),
  env(
    'workshop',
    'Workshop',
    [0.2, 0.19, 0.18],
    [0.45, 0.42, 0.38],
    [0.3, 0.28, 0.26],
    [-0.4, -0.5, 0.8],
    [1, 0.9, 0.78],
    1.2,
    0.42,
  ),
  env(
    'sunset',
    'Sunset',
    [0.2, 0.25, 0.5],
    [0.98, 0.55, 0.3],
    [0.25, 0.2, 0.18],
    [0.85, -0.2, 0.25],
    [1, 0.6, 0.35],
    1.6,
    0.38,
  ),
  env(
    'dark-room',
    'Dark room',
    [0.03, 0.03, 0.04],
    [0.08, 0.08, 0.1],
    [0.05, 0.05, 0.06],
    [0.4, -0.6, 0.7],
    [0.9, 0.95, 1],
    1.8,
    0.16,
  ),
  env(
    'white-room',
    'White room',
    [0.92, 0.93, 0.95],
    [0.98, 0.98, 0.99],
    [0.9, 0.9, 0.91],
    [0.3, -0.4, 0.85],
    [1, 1, 1],
    0.9,
    0.85,
  ),
];

export const RENDER_RESOLUTION_PRESETS = [
  { preset: 'preview', width: 640, height: 400 },
  { preset: 'hd', width: 1280, height: 720 },
  { preset: 'full-hd', width: 1920, height: 1080 },
  { preset: 'square', width: 1080, height: 1080 },
  { preset: 'print-a4-150dpi', width: 1754, height: 1240 },
  { preset: '4k', width: 3840, height: 2160 },
];

export type Vec3 = [number, number, number];

export interface CadRenderTexture {
  width: number;
  height: number;
  rgba: Uint8Array;
}

export interface CadRenderInput {
  mesh: { positions: number[]; indices: number[] };
  design: CadDesign;
  scene: CadRenderScene;
  /** Decoded decal/canvas pixels by id (server-supplied). */
  textures?: Record<string, CadRenderTexture> | undefined;
  /** Custom environment gradient sampled from the uploaded image. */
  customEnvironment?: CadRenderEnvironment | undefined;
  /** Animation overrides: global opacity + explode scale about centre. */
  opacityScale?: number | undefined;
  explodeScale?: number | undefined;
  /** Extra model rotation (turntable/animation), degrees around Z. */
  modelRotationDeg?: number | undefined;
  /** Trail line segments in model space. */
  trailSegments?: Array<[Vec3 | undefined, Vec3]> | undefined;
}

export interface CadRenderResult {
  width: number;
  height: number;
  rgba: Uint8Array;
  triangles: number;
  environmentName: string;
}

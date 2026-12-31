import { defaultThreeDParams } from './default-three-d-params';
import type { ThreeDParams } from './model';
import { clamp } from './three-d-clamp';

/** Normalise/clamp 3D parameters coming from any source. */
export function normalizeThreeDParams(input: Partial<ThreeDParams>): ThreeDParams {
  const d = defaultThreeDParams();
  const num = (v: number | undefined, fallback: number, lo: number, hi: number) =>
    typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : fallback;
  return {
    depth: num(input.depth, d.depth, 0, 2000),
    bevelHeight: num(input.bevelHeight, d.bevelHeight, 0, 500),
    bevelShape: ['none', 'round', 'angle'].includes(input.bevelShape ?? '')
      ? (input.bevelShape as ThreeDParams['bevelShape'])
      : d.bevelShape,
    cap: input.cap ?? d.cap,
    perspective: num(input.perspective, d.perspective, 0, 100),
    rotationX: num(input.rotationX, d.rotationX, -180, 180),
    rotationY: num(input.rotationY, d.rotationY, -180, 180),
    rotationZ: num(input.rotationZ, d.rotationZ, -180, 180),
    revolveAngle: num(input.revolveAngle, d.revolveAngle, 0, 360),
    offset: num(input.offset, d.offset, -2000, 2000),
    volume: num(input.volume, d.volume, 0, 100),
    surface: ['wireframe', 'no-shading', 'diffuse', 'plastic'].includes(input.surface ?? '')
      ? (input.surface as ThreeDParams['surface'])
      : d.surface,
    output: input.output === 'raster' ? 'raster' : 'vector',
    lightingIntensity: num(input.lightingIntensity, d.lightingIntensity, 0, 300),
    lightingAngle: num(input.lightingAngle, d.lightingAngle, -360, 360),
    lightingElevation: num(input.lightingElevation, d.lightingElevation, -90, 90),
    materialRoughness: num(input.materialRoughness, d.materialRoughness, 0, 100),
    materialMetalness: num(input.materialMetalness, d.materialMetalness, 0, 100),
    mapArtSymbolId: input.mapArtSymbolId,
    positionPreset: input.positionPreset,
  };
}

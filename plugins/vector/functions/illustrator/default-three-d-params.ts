import type { ThreeDParams } from './model';

export function defaultThreeDParams(): ThreeDParams {
  return {
    depth: 50,
    bevelHeight: 0,
    bevelShape: 'none',
    cap: true,
    perspective: 0,
    rotationX: -18,
    rotationY: -26,
    rotationZ: 8,
    revolveAngle: 360,
    offset: 0,
    volume: 60,
    surface: 'diffuse',
    output: 'vector',
    lightingIntensity: 100,
    lightingAngle: -45,
    lightingElevation: 45,
    materialRoughness: 40,
    materialMetalness: 0,
  };
}

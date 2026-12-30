import type { CadTransform } from '../cad-types';
import type { CadMatrix } from './assembly';

/** Matrix → transform (Euler ZYX, matching CadTransform rotation). */
export function matrixToTransform(matrix: CadMatrix): CadTransform {
  const clamp = (value: number) => Math.min(1, Math.max(-1, value));
  const ry = Math.asin(clamp(-matrix[8]));
  const rx = Math.atan2(matrix[9], matrix[10]);
  const rz = Math.atan2(matrix[4], matrix[0]);
  const deg = (radians: number) => (radians * 180) / Math.PI;
  return {
    translation: [matrix[3], matrix[7], matrix[11]],
    rotation: [deg(rx), deg(ry), deg(rz)],
  };
}

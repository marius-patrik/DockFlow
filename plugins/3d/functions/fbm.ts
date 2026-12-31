import { clamp } from './clamp';
import type { Vec3 } from './scene-types';
import { valueNoise } from './value-noise';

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

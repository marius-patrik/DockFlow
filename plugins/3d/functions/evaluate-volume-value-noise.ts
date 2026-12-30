import { hashNoise } from './evaluate-volume-hash-noise';

export function valueNoise(x: number, y: number, z: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const fade = (t: number) => t * t * (3 - 2 * t);
  const fx = fade(x - xi);
  const fy = fade(y - yi);
  const fz = fade(z - zi);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  return lerp(
    lerp(
      lerp(hashNoise(xi, yi, zi), hashNoise(xi + 1, yi, zi), fx),
      lerp(hashNoise(xi, yi + 1, zi), hashNoise(xi + 1, yi + 1, zi), fx),
      fy,
    ),
    lerp(
      lerp(hashNoise(xi, yi, zi + 1), hashNoise(xi + 1, yi, zi + 1), fx),
      lerp(hashNoise(xi, yi + 1, zi + 1), hashNoise(xi + 1, yi + 1, zi + 1), fx),
      fy,
    ),
    fz,
  );
}

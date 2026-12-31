import { latticeHash } from './sculpt-texture-lattice-hash';
import { smoothstep } from './sculpt-texture-smoothstep';

/** Trilinear value noise at a 3D point, 0..1. */
export function valueNoise(x: number, y: number, z: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = smoothstep(x - xi);
  const yf = smoothstep(y - yi);
  const zf = smoothstep(z - zi);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  return lerp(
    lerp(
      lerp(latticeHash(xi, yi, zi), latticeHash(xi + 1, yi, zi), xf),
      lerp(latticeHash(xi, yi + 1, zi), latticeHash(xi + 1, yi + 1, zi), xf),
      yf,
    ),
    lerp(
      lerp(latticeHash(xi, yi, zi + 1), latticeHash(xi + 1, yi, zi + 1), xf),
      lerp(latticeHash(xi, yi + 1, zi + 1), latticeHash(xi + 1, yi + 1, zi + 1), xf),
      yf,
    ),
    zf,
  );
}

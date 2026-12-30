import type { Vec3 } from './surface';

export const pathLength = (path: Vec3[]): number =>
  path.reduce((sum, p, i) => {
    if (i === 0) return sum;
    const q = path[i - 1] as Vec3;
    return sum + Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  }, 0);

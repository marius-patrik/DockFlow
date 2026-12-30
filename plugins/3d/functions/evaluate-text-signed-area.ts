import type { Pt } from './evaluate-text';

export const signedArea = (polygon: Pt[]) =>
  polygon.reduce((sum, p, i) => {
    const q = polygon[(i + 1) % polygon.length] as Pt;
    return sum + p[0] * q[1] - q[0] * p[1];
  }, 0) / 2;

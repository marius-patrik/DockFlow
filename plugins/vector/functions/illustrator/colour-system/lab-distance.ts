import { hexToLab } from '../hex-to-lab';

export const labDistance = (a: string, b: string) => {
  const la = hexToLab(a);
  const lb = hexToLab(b);
  return Math.hypot(la.l - lb.l, la.a - lb.a, la.b - lb.b);
};

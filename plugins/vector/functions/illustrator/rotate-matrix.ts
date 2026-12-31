import type { Vec } from './model';
import type { Matrix } from './path-ops';
import { around } from './path-ops-around';

export const rotateMatrix = (degrees: number, pivot: Vec): Matrix => {
  const r = (degrees * Math.PI) / 180;
  return around(pivot, {
    a: Math.cos(r),
    b: Math.sin(r),
    c: -Math.sin(r),
    d: Math.cos(r),
    e: 0,
    f: 0,
  });
};

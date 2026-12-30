import type { Vec3 } from '../scene-types';

export const rotateVec = (v: Vec3, euler: Vec3): Vec3 => {
  const [x, y, z] = euler;
  let [a, b, c] = v;
  let t = b * Math.cos(x) - c * Math.sin(x);
  c = b * Math.sin(x) + c * Math.cos(x);
  b = t;
  t = a * Math.cos(y) + c * Math.sin(y);
  c = -a * Math.sin(y) + c * Math.cos(y);
  a = t;
  t = a * Math.cos(z) - b * Math.sin(z);
  b = a * Math.sin(z) + b * Math.cos(z);
  return [t, b, c];
};

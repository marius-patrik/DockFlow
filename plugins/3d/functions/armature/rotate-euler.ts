import type { Vec3 } from '../scene-types';

/** Euler XYZ rotation of a vector (radians). */
export function rotateEuler(v: Vec3, euler: Vec3): Vec3 {
  const [x, y, z] = euler;
  let [a, b, c] = v;
  // X
  [b, c] = [b * Math.cos(x) - c * Math.sin(x), b * Math.sin(x) + c * Math.cos(x)];
  // Y
  [a, c] = [a * Math.cos(y) + c * Math.sin(y), -a * Math.sin(y) + c * Math.cos(y)];
  // Z
  [a, b] = [a * Math.cos(z) - b * Math.sin(z), a * Math.sin(z) + b * Math.cos(z)];
  return [a, b, c];
}

import { clamp } from './clamp';

export function principalStresses(s: number[]): [number, number, number] {
  const [sx = 0, sy = 0, sz = 0, txy = 0, tyz = 0, txz = 0] = s;
  const i1 = sx + sy + sz;
  const i2 = sx * sy + sy * sz + sz * sx - txy ** 2 - tyz ** 2 - txz ** 2;
  const i3 = sx * sy * sz + 2 * txy * tyz * txz - sx * tyz ** 2 - sy * txz ** 2 - sz * txy ** 2;
  // Trigonometric solution of the characteristic cubic.
  const p = i1 ** 2 / 3 - i2;
  if (p <= 0) return [i1 / 3, i1 / 3, i1 / 3];
  const q = (2 * i1 ** 3) / 27 - (i1 * i2) / 3 + i3;
  const phi = Math.acos(clamp(((3 * q) / (2 * p)) * Math.sqrt(3 / p), -1, 1)) / 3;
  const r = 2 * Math.sqrt(p / 3);
  const values: [number, number, number] = [
    i1 / 3 + r * Math.cos(phi),
    i1 / 3 + r * Math.cos(phi - (2 * Math.PI) / 3),
    i1 / 3 + r * Math.cos(phi - (4 * Math.PI) / 3),
  ];
  return values.sort((a, b) => b - a) as [number, number, number];
}

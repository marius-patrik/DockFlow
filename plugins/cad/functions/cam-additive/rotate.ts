import type { Vec3 } from './additive-catalogue';

export function rotate(v: Vec3, rxDeg: number, ryDeg: number): Vec3 {
  const rx = (rxDeg * Math.PI) / 180;
  const ry = (ryDeg * Math.PI) / 180;
  const y1 = v[1] * Math.cos(rx) - v[2] * Math.sin(rx);
  const z1 = v[1] * Math.sin(rx) + v[2] * Math.cos(rx);
  return [v[0] * Math.cos(ry) + z1 * Math.sin(ry), y1, -v[0] * Math.sin(ry) + z1 * Math.cos(ry)];
}

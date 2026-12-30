import type { ThreeDParams, Vec } from './model';
import type { Vec3 } from './three-d';

export function rotatePoint(p: Vec3, params: ThreeDParams, centre: Vec): Vec3 {
  const rx = (params.rotationX * Math.PI) / 180;
  const ry = (params.rotationY * Math.PI) / 180;
  const rz = (params.rotationZ * Math.PI) / 180;
  let { x, y, z } = { x: p.x - centre.x, y: p.y - centre.y, z: p.z };
  // X then Y then Z (Illustrator classic order approximation).
  [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
  [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
  [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
  return { x: x + centre.x, y: y + centre.y, z };
}

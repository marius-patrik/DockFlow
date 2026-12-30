import type { BlenderMesh, Vec3 } from '../scene-types';
import { cross3 } from './cross3';
import { length3 } from './length3';
import { sub3 } from './sub3';

export function faceArea3d(mesh: BlenderMesh, face: number[]): number {
  let area = 0;
  const origin = mesh.vertices[face[0] as number] as Vec3;
  for (let i = 1; i < face.length - 1; i++) {
    const a = sub3(mesh.vertices[face[i] as number] as Vec3, origin);
    const b = sub3(mesh.vertices[face[i + 1] as number] as Vec3, origin);
    area += length3(cross3(a, b)) / 2;
  }
  return area;
}

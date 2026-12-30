import { faceNormal } from '../face-normal';
import type { BlenderMesh, BlenderUvMap, Vec2, Vec3 } from '../scene-types';
import { cross3 } from './cross3';
import { dot3 } from './dot3';
import { normalize3 } from './normalize3';

export function projectPlanar(mesh: BlenderMesh, faces: number[], map: BlenderUvMap) {
  const normal: Vec3 = [0, 0, 0];
  for (const face of faces) {
    const n = faceNormal(mesh, mesh.faces[face] as number[]);
    normal[0] += n[0];
    normal[1] += n[1];
    normal[2] += n[2];
  }
  const axis = normalize3(normal);
  const helper: Vec3 = Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const uAxis = normalize3(cross3(helper, axis));
  const vAxis = cross3(axis, uAxis);
  for (const face of faces) {
    map.uvs[face] = (mesh.faces[face] as number[]).map((vertex) => {
      const pos = mesh.vertices[vertex] as Vec3;
      return [dot3(pos, uAxis), dot3(pos, vAxis)] as Vec2;
    });
  }
}

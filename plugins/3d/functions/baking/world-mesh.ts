import type { BlenderObject, Vec3 } from '../scene-types';
import { add } from './add';
import type { WorldMesh } from './baking-types';
import { cross } from './cross';
import { normalize3 } from './normalize3';
import { objectMesh } from './object-mesh';
import { rotateEuler } from './rotate-euler';
import { sub } from './sub';

export function worldMesh(object: BlenderObject): WorldMesh | null {
  const mesh = objectMesh(object);
  if (!mesh || !mesh.faces.length) return null;
  const { position, rotation, scale } = object.transform;
  const positions = mesh.vertices.map((v) =>
    add(position, rotateEuler([v[0] * scale[0], v[1] * scale[1], v[2] * scale[2]], rotation)),
  );
  const normals: Vec3[] = mesh.vertices.map(() => [0, 0, 0]);
  for (const face of mesh.faces) {
    for (let i = 1; i + 1 < face.length; i++) {
      const a = positions[face[0] as number] as Vec3;
      const b = positions[face[i] as number] as Vec3;
      const c = positions[face[i + 1] as number] as Vec3;
      const n = cross(sub(b, a), sub(c, a));
      for (const idx of [face[0] as number, face[i] as number, face[i + 1] as number]) {
        const acc = normals[idx] as Vec3;
        normals[idx] = [acc[0] + n[0], acc[1] + n[1], acc[2] + n[2]];
      }
    }
  }
  return { object, mesh, positions, normals: normals.map(normalize3) };
}

import type { CadFormBody } from '../../cad-types';
import { add } from './add';
import { cross } from './cross';
import type { Vec3 } from './form-types';
import { sub } from './sub';
import { unit } from './unit';

export function vertexNormals(body: CadFormBody): Vec3[] {
  const normals = body.vertices.map((): Vec3 => [0, 0, 0]);
  for (const face of body.faces) {
    const points = face.map((i) => body.vertices[i] as Vec3);
    const normal = cross(
      sub(points[1] as Vec3, points[0] as Vec3),
      sub(points[2] as Vec3, points[0] as Vec3),
    );
    for (const index of face) normals[index] = add(normals[index] as Vec3, normal);
  }
  return normals.map(unit);
}

import type { CadFormBody } from '../../cad-types';
import type { Vec3 } from './form-types';
import { length } from './length';
import { sub } from './sub';

/** Weld coincident vertices (primitive construction + symmetry bake). */
export function weldCoincident(body: CadFormBody, epsilon = 1e-6): CadFormBody {
  const vertices: Vec3[] = [];
  const remap = new Map<number, number>();
  body.vertices.forEach((vertex, index) => {
    const found = vertices.findIndex((v) => length(sub(v, vertex)) <= epsilon);
    if (found >= 0) remap.set(index, found);
    else {
      remap.set(index, vertices.length);
      vertices.push(vertex);
    }
  });
  const faces = body.faces
    .map((face) => [...new Set(face.map((i) => remap.get(i) as number))])
    .filter((face) => face.length >= 3);
  const creases = (body.creases ?? [])
    .map(([a, b]): [number, number] => [remap.get(a) as number, remap.get(b) as number])
    .filter(([a, b]) => a !== b);
  return { ...body, vertices, faces, creases };
}

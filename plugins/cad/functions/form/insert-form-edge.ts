import type { CadFormBody } from '../../cad-types';
import { add } from './add';
import { cloneBody } from './clone-body';
import type { Vec3 } from './form-types';
import { scale } from './scale';
import { weldCoincident } from './weld-coincident';

/** Insert edge: split a quad across opposite edge midpoints. */
export function insertFormEdge(
  body: CadFormBody,
  faceIndex: number,
): { body: CadFormBody; warnings: string[] } {
  const face = body.faces[faceIndex];
  if (!face || face.length !== 4) {
    return { body: cloneBody(body), warnings: ['insert edge needs a quad face'] };
  }
  const vertices = [...body.vertices];
  const mid = (a: number, b: number): number => {
    vertices.push(scale(add(body.vertices[a] as Vec3, body.vertices[b] as Vec3), 0.5));
    return vertices.length - 1;
  };
  const m01 = mid(face[0] as number, face[1] as number);
  const m23 = mid(face[2] as number, face[3] as number);
  const faces = body.faces.filter((_, i) => i !== faceIndex);
  faces.push([face[0] as number, m01, m23, face[3] as number]);
  faces.push([m01, face[1] as number, face[2] as number, m23]);
  return { body: weldCoincident({ ...cloneBody(body), vertices, faces }), warnings: [] };
}

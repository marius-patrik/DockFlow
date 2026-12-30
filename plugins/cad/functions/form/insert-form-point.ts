import type { CadFormBody } from '../../cad-types';
import { centroid } from './centroid';
import { cloneBody } from './clone-body';
import type { Vec3 } from './form-types';

/** Insert point: centroid vertex fanned to the face corners. */
export function insertFormPoint(
  body: CadFormBody,
  faceIndex: number,
): { body: CadFormBody; warnings: string[] } {
  const face = body.faces[faceIndex];
  if (!face) return { body: cloneBody(body), warnings: ['insert point needs a face'] };
  const vertices = [...body.vertices, centroid(face.map((i) => body.vertices[i] as Vec3))];
  const centre = vertices.length - 1;
  const faces = body.faces.filter((_, i) => i !== faceIndex);
  face.forEach((a, i) => {
    faces.push([a, face[(i + 1) % face.length] as number, centre]);
  });
  return { body: { ...cloneBody(body), vertices, faces }, warnings: [] };
}

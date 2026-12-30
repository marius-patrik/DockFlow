import type { CadFormBody } from '../../cad-types';
import { add } from './add';
import { cloneBody } from './clone-body';
import { finite } from './finite';
import { formEdges } from './form-edges';
import type { Vec3 } from './form-types';
import { scale } from './scale';
import { vertexNormals } from './vertex-normals';
import { weldCoincident } from './weld-coincident';

/** Thicken: offset copy along vertex normals plus boundary walls. */
export function thickenForm(
  body: CadFormBody,
  thickness: number,
  direction: 'inside' | 'outside' | 'both' = 'outside',
): { body: CadFormBody; warnings: string[] } {
  const wall = Math.abs(finite(thickness, 0));
  if (!wall) return { body: cloneBody(body), warnings: ['thicken needs a wall thickness'] };
  const normals = vertexNormals(body);
  const offset = (sign: number, amount: number): Vec3[] =>
    body.vertices.map((vertex, index) => add(vertex, scale(normals[index] as Vec3, sign * amount)));
  const outer =
    direction === 'inside' ? body.vertices : offset(1, direction === 'both' ? wall / 2 : wall);
  const inner =
    direction === 'outside' ? body.vertices : offset(-1, direction === 'both' ? wall / 2 : wall);
  const vertices = [...outer, ...inner];
  const base = outer.length;
  const faces = [
    ...body.faces,
    ...body.faces.map((face) => [...face].reverse().map((i) => base + i)),
  ];
  for (const edge of formEdges(body).filter((e) => e.boundary)) {
    faces.push([edge.a, edge.b, base + edge.b, base + edge.a]);
  }
  return {
    body: weldCoincident({ ...cloneBody(body), vertices, faces, symmetry: null }),
    warnings: [],
  };
}

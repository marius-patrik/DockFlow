import type { CadFormBody } from '../../cad-types';
import { add } from './add';
import { cloneBody } from './clone-body';
import type { Vec3 } from './form-types';
import { scale } from './scale';
import { weldCoincident } from './weld-coincident';

/** Weld two vertices (merge edges welds both endpoint pairs). */
export function weldFormVertices(
  body: CadFormBody,
  a: number,
  b: number,
): { body: CadFormBody; warnings: string[] } {
  if (!body.vertices[a] || !body.vertices[b] || a === b) {
    return { body: cloneBody(body), warnings: ['weld needs two distinct vertices'] };
  }
  const vertices = body.vertices.map((vertex, index) =>
    index === a || index === b
      ? scale(add(body.vertices[a] as Vec3, body.vertices[b] as Vec3), 0.5)
      : vertex,
  );
  return {
    body: weldCoincident({ ...cloneBody(body), vertices }, 1e-9),
    warnings: [],
  };
}

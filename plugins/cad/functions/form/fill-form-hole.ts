import type { CadFormBody } from '../../cad-types';
import { bodyEdgeKey } from './body-edge-key';
import { centroid } from './centroid';
import { cloneBody } from './clone-body';
import { formEdges } from './form-edges';
import type { Vec3 } from './form-types';

/** Fill hole: fan the first boundary loop to its centroid. */
export function fillFormHole(body: CadFormBody): { body: CadFormBody; warnings: string[] } {
  const boundary = formEdges(body).filter((edge) => edge.boundary);
  if (!boundary.length) return { body: cloneBody(body), warnings: ['form body has no hole'] };
  const loop: number[] = [boundary[0]?.a as number];
  const used = new Set<string>();
  let current = boundary[0]?.a as number;
  for (let guard = 0; guard <= boundary.length; guard++) {
    const next = boundary.find(
      (edge) =>
        !used.has(bodyEdgeKey(edge.a, edge.b)) && (edge.a === current || edge.b === current),
    );
    if (!next) break;
    used.add(bodyEdgeKey(next.a, next.b));
    current = next.a === current ? next.b : next.a;
    if (current === loop[0]) break;
    loop.push(current);
  }
  if (loop.length < 3) return { body: cloneBody(body), warnings: ['boundary loop is degenerate'] };
  const vertices = [...body.vertices, centroid(loop.map((i) => body.vertices[i] as Vec3))];
  const centre = vertices.length - 1;
  const faces = [...body.faces];
  loop.forEach((a, i) => {
    faces.push([loop[(i + 1) % loop.length] as number, a, centre]);
  });
  return { body: { ...cloneBody(body), vertices, faces }, warnings: [] };
}

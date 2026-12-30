import type { CadFormBody } from '../../cad-types';
import { bodyEdgeKey } from './body-edge-key';
import type { FormEdge } from './form-edge';

export function formEdges(body: CadFormBody): FormEdge[] {
  const creaseKeys = new Set((body.creases ?? []).map(([a, b]) => bodyEdgeKey(a, b)));
  const map = new Map<string, FormEdge>();
  body.faces.forEach((face, faceIndex) => {
    face.forEach((a, i) => {
      const b = face[(i + 1) % face.length] as number;
      const key = bodyEdgeKey(a, b);
      const edge = map.get(key) ?? {
        a: Math.min(a, b),
        b: Math.max(a, b),
        faces: [],
        boundary: false,
        crease: creaseKeys.has(key),
      };
      edge.faces.push(faceIndex);
      map.set(key, edge);
    });
  });
  return [...map.values()].map((edge) => ({ ...edge, boundary: edge.faces.length === 1 }));
}

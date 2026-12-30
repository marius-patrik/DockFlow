import type { CadFormBody } from '../../cad-types';
import { bodyEdgeKey } from './body-edge-key';
import { cloneBody } from './clone-body';
import { formEdges } from './form-edges';

export function setFormCrease(
  body: CadFormBody,
  edgeIndex: number,
  crease: boolean,
): { body: CadFormBody; warnings: string[] } {
  const edge = formEdges(body)[edgeIndex];
  if (!edge) return { body: cloneBody(body), warnings: ['crease needs an edge'] };
  const key = bodyEdgeKey(edge.a, edge.b);
  const creases = (body.creases ?? []).filter(([a, b]) => bodyEdgeKey(a, b) !== key);
  if (crease) creases.push([edge.a, edge.b]);
  return { body: { ...cloneBody(body), creases }, warnings: [] };
}

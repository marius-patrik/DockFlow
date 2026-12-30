import type { CadFormBody, CadFormSelectionMode } from '../../cad-types';
import { formEdges } from './form-edges';

/** Expand a face/edge/vertex selection to its vertex set. */
export function selectionVertices(
  body: CadFormBody,
  mode: CadFormSelectionMode,
  ids: number[],
): number[] {
  const edges = formEdges(body);
  const picked = new Set<number>();
  for (const id of ids) {
    if (mode === 'vertex' && body.vertices[id]) picked.add(id);
    if (mode === 'face') for (const v of body.faces[id] ?? []) picked.add(v);
    if (mode === 'edge' && edges[id]) {
      picked.add(edges[id].a);
      picked.add(edges[id].b);
    }
  }
  return [...picked].sort((a, b) => a - b);
}

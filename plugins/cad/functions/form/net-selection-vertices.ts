import type { CadFormSelectionMode } from '../../cad-types';
import { edgeFaceCounts } from './edge-face-counts';
import type { FormNet } from './form-types';

export function netSelectionVertices(
  net: FormNet,
  selection: number[],
  mode: CadFormSelectionMode,
): number[] {
  const out = new Set<number>();
  for (const index of selection) {
    if (!Number.isInteger(index) || index < 0) continue;
    if (mode === 'vertex') {
      if (index < net.vertices.length) out.add(index);
    } else if (mode === 'face') {
      for (const vertex of net.faces[index] ?? []) out.add(vertex);
    } else {
      // Edge selection indexes the sorted unique edge list.
      const edges = [...edgeFaceCounts(net).keys()].sort();
      const key = edges[index];
      if (key) for (const part of key.split('-')) out.add(Number(part));
    }
  }
  return [...out];
}

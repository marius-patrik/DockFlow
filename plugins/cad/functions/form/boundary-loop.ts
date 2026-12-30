import { edgeFaceCounts } from './edge-face-counts';
import { edgeKey } from './edge-key';
import type { FormNet } from './form-types';

export function boundaryLoop(net: FormNet): number[] {
  const counts = edgeFaceCounts(net);
  const next = new Map<number, number>();
  for (const face of net.faces) {
    for (let i = 0; i < face.length; i++) {
      const a = face[i] as number;
      const b = face[(i + 1) % face.length] as number;
      if (counts.get(edgeKey(a, b)) === 1) next.set(a, b);
    }
  }
  const start = next.keys().next().value as number | undefined;
  if (start === undefined) return [];
  const loop = [start];
  let current = next.get(start);
  while (current !== undefined && current !== start && loop.length <= next.size + 1) {
    loop.push(current);
    current = next.get(current);
  }
  return loop;
}

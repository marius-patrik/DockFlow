import { edgeKey } from './edge-key';
import type { FormNet } from './form-types';

export function edgeFaceCounts(net: FormNet): Map<string, number> {
  const counts = new Map<string, number>();
  for (const face of net.faces) {
    for (let i = 0; i < face.length; i++) {
      const key = edgeKey(face[i] as number, face[(i + 1) % face.length] as number);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return counts;
}

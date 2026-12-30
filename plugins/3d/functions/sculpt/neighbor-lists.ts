import type { BlenderMesh } from '@/lib/blender/scene-types/object-types';
import { meshEdges } from '../mesh-edges';

export function neighborLists(mesh: BlenderMesh): number[][] {
  const lists = mesh.vertices.map(() => new Set<number>());
  for (const [a, b] of meshEdges(mesh)) {
    lists[a]?.add(b);
    lists[b]?.add(a);
  }
  return lists.map((set) => [...set]);
}

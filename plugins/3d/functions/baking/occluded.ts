import type { Vec3 } from '../scene-types';
import type { BvhNode } from './baking-types';
import { rayBox } from './ray-box';
import { rayTriangle } from './ray-triangle';

export function occluded(node: BvhNode | null, origin: Vec3, dir: Vec3, maxDist: number): boolean {
  if (!node || !rayBox(origin, dir, node.min, node.max, maxDist)) return false;
  if (node.triangles) return node.triangles.some((t) => rayTriangle(origin, dir, t, maxDist));
  return (
    occluded(node.left ?? null, origin, dir, maxDist) ||
    occluded(node.right ?? null, origin, dir, maxDist)
  );
}

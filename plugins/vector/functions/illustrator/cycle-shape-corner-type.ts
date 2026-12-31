import type { ShapeNode } from './shapes';
import { updateLiveShape } from './update-live-shape';

/** Clicking a corner widget cycles round → inverted → chamfer. */
export function cycleShapeCornerType(node: ShapeNode, index: number): ShapeNode {
  const types = [
    ...(node.live?.cornerTypes ?? ['round', 'round', 'round', 'round']),
  ] as NonNullable<ShapeNode['live']>['cornerTypes'];
  const order = ['round', 'inverted', 'chamfer'] as const;
  const current = types?.[index] ?? 'round';
  if (types) types[index] = order[(order.indexOf(current) + 1) % order.length] ?? 'round';
  const radii = node.live?.cornerRadii ?? [0, 0, 0, 0];
  return updateLiveShape(node, {
    cornerTypes: types,
    cornerRadii:
      (radii[index] ?? 0) > 0
        ? radii
        : (radii.map((r, i) =>
            i === index ? Math.min(node.width, node.height) / 8 : r,
          ) as typeof radii),
  });
}

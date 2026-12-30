import type { BlenderMetaballElement, Vec3 } from './scene-types';

/** Influence bounds of one element (centre ± core extent + radius). */
function elementBounds(element: BlenderMetaballElement): { min: Vec3; max: Vec3 } {
  const extent =
    element.type === 'ellipsoid'
      ? ((Math.max(...element.size.map(Math.abs)) * element.radius) as number)
      : Math.max(...element.size.map(Math.abs)) + element.radius;
  return {
    min: [element.co[0] - extent, element.co[1] - extent, element.co[2] - extent],
    max: [element.co[0] + extent, element.co[1] + extent, element.co[2] + extent],
  };
}

export function metaballBounds(elements: BlenderMetaballElement[]): { min: Vec3; max: Vec3 } {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const element of elements) {
    const bounds = elementBounds(element);
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis] as number, bounds.min[axis] as number);
      max[axis] = Math.max(max[axis] as number, bounds.max[axis] as number);
    }
  }
  return { min, max };
}

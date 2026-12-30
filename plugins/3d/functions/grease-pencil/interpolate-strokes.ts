import type { BlenderGreasePencilPoint, BlenderGreasePencilStroke, Vec3 } from '../scene-types';
import { clone } from './clone';

export function interpolateStrokes(
  from: BlenderGreasePencilStroke[],
  to: BlenderGreasePencilStroke[],
  factor: number,
): BlenderGreasePencilStroke[] {
  if (from.length !== to.length) return clone(from);
  return from.map((stroke, strokeIndex) => {
    const target = to[strokeIndex];
    if (!target || target.points.length !== stroke.points.length) return clone(stroke);
    const copy = clone(stroke);
    copy.points = stroke.points.map((entry, index) => {
      const other = target.points[index] as BlenderGreasePencilPoint;
      return {
        ...clone(entry),
        position: entry.position.map(
          (value, axis) => value + ((other.position[axis] as number) - value) * factor,
        ) as Vec3,
        radius: entry.radius + (other.radius - entry.radius) * factor,
        opacity: entry.opacity + (other.opacity - entry.opacity) * factor,
      };
    });
    return copy;
  });
}

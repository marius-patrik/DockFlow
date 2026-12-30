import type { Vec3 } from '../scene-types';
import type { FieldContext, GeometryValue } from './geometry-node-catalogue';

export function instanceContexts(g: GeometryValue): FieldContext[] {
  return g.instances.map((instance, index) => ({
    index,
    position: instance.position,
    normal: [0, 1, 0] as Vec3,
    attributes: g.attributes,
    domain: 'instance' as const,
  }));
}

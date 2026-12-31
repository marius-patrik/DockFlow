import type { BlenderGreasePencilPoint, Vec3 } from '../scene-types';

export function point(position: Vec3, radius = 0.02, opacity = 1): BlenderGreasePencilPoint {
  return {
    position: [...position],
    radius,
    opacity,
    rotation: 0,
    uv: [0, 0],
    color: [0, 0, 0, 1],
    weight: 0,
  };
}

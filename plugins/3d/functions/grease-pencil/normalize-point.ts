import type { BlenderGreasePencilPoint } from '../scene-types';
import { clamp } from './clamp';
import { finite } from './finite';

export function normalizePoint(raw: Partial<BlenderGreasePencilPoint>): BlenderGreasePencilPoint {
  const position = Array.isArray(raw.position) ? raw.position : [0, 0, 0];
  const color = Array.isArray(raw.color) ? raw.color : [0, 0, 0, 1];
  return {
    position: [finite(position[0], 0), finite(position[1], 0), finite(position[2], 0)],
    radius: clamp(finite(raw.radius, 0.02), 0.0001, 10),
    opacity: clamp(finite(raw.opacity, 1), 0, 1),
    rotation: finite(raw.rotation, 0),
    uv: [finite(raw.uv?.[0], 0), finite(raw.uv?.[1], 0)],
    color: [
      clamp(finite(color[0], 0), 0, 1),
      clamp(finite(color[1], 0), 0, 1),
      clamp(finite(color[2], 0), 0, 1),
      clamp(finite(color[3], 1), 0, 1),
    ],
    weight: clamp(finite(raw.weight, 0), 0, 1),
  };
}

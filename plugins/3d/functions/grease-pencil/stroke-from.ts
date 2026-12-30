import type { BlenderGreasePencilStroke, Vec3 } from '../scene-types';
import { point } from './point';
import { uid } from './uid';

export function strokeFrom(
  materialId: string,
  positions: Vec3[],
  options: { cyclic?: boolean; fill?: boolean; radius?: number } = {},
): BlenderGreasePencilStroke {
  return {
    id: uid('gp-stroke'),
    materialId,
    cyclic: options.cyclic ?? false,
    capStart: 'round',
    capEnd: 'round',
    selected: false,
    fill: options.fill ?? false,
    points: positions.map((position, index) => {
      const entry = point(position, options.radius ?? 0.02);
      entry.uv = [positions.length > 1 ? index / (positions.length - 1) : 0, 0];
      return entry;
    }),
  };
}

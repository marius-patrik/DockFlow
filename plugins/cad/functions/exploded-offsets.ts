import type { CadVec3 } from './viewport-types';

export function explodedOffsets(
  components: Array<{ id: string; centre: CadVec3 }>,
  factor: number,
  manual: Record<string, CadVec3> = {},
): Record<string, CadVec3> {
  const offsets: Record<string, CadVec3> = {};
  if (components.length === 0) return offsets;
  const centroid: CadVec3 = [0, 0, 0];
  for (const component of components) {
    centroid[0] += component.centre[0] / components.length;
    centroid[1] += component.centre[1] / components.length;
    centroid[2] += component.centre[2] / components.length;
  }
  for (const component of components) {
    const override = manual[component.id];
    offsets[component.id] = override
      ? [...override]
      : [
          (component.centre[0] - centroid[0]) * factor,
          (component.centre[1] - centroid[1]) * factor,
          (component.centre[2] - centroid[2]) * factor,
        ];
  }
  return offsets;
}

import type { Vec3 } from '@/lib/blender/scene-types/object-types';
import { mirroredDabs } from './mirrored-dabs';
import { rotateAroundAxis } from './rotate-around-axis';
import type { SculptBrush, SculptDab } from './sculpt-types';

/** All symmetry copies of a dab: mirror × radial × tile (slice 16).
 * Radial rotates position/normal/delta around the chosen axis
 * through the origin; tile repeats at ±spacing per enabled axis. */
export function symmetryDabs(dab: SculptDab, brush: SculptBrush): SculptDab[] {
  let variants = mirroredDabs(dab, brush.symmetry);
  const radial = brush.radialCount ?? 1;
  if (radial > 1) {
    const axis = brush.radialAxis ?? 1;
    variants = variants.flatMap((variant) =>
      Array.from({ length: radial }, (_, k) => {
        if (k === 0) return variant;
        const angle = (k / radial) * Math.PI * 2;
        return {
          ...variant,
          co: rotateAroundAxis(variant.co, axis, angle),
          normal: rotateAroundAxis(variant.normal, axis, angle),
          delta: variant.delta ? rotateAroundAxis(variant.delta, axis, angle) : undefined,
        };
      }),
    );
  }
  const tile = brush.tileOffsets ?? [0, 0, 0];
  for (let axis = 0; axis < 3; axis++) {
    const spacing = tile[axis] as number;
    if (spacing <= 0) continue;
    variants = variants.flatMap((variant) =>
      [-1, 0, 1].map((step) => {
        if (step === 0) return variant;
        const co = [...variant.co] as Vec3;
        co[axis] = (co[axis] as number) + step * spacing;
        return { ...variant, co };
      }),
    );
  }
  return variants.slice(0, 4096);
}

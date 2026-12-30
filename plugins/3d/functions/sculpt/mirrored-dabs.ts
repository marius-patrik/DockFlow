import type { Vec3 } from '@/lib/blender/scene-types/object-types';
import type { SculptDab } from './sculpt-types';

export function mirroredDabs(dab: SculptDab, symmetry: [boolean, boolean, boolean]): SculptDab[] {
  let variants: SculptDab[] = [dab];
  for (let axis = 0; axis < 3; axis++) {
    if (!symmetry[axis]) continue;
    const flipped = variants.map((variant) => {
      const co = [...variant.co] as Vec3;
      const normal = [...variant.normal] as Vec3;
      const delta = variant.delta ? ([...variant.delta] as Vec3) : undefined;
      co[axis] = -(co[axis] as number);
      normal[axis] = -(normal[axis] as number);
      if (delta) delta[axis] = -(delta[axis] as number);
      return { ...variant, co, normal, delta };
    });
    variants = [...variants, ...flipped];
  }
  return variants;
}

import type { AdditiveShape } from './additive-catalogue';
import { heightfieldModel } from './heightfield-model';

export function shapeVolumeMm3(shape: AdditiveShape): number {
  const [sx, sy, sz] = shape.sizeMm;
  if (shape.kind === 'box') return sx * sy * sz;
  if (shape.kind === 'cylinder') return Math.PI * (sx / 2) ** 2 * sz;
  if (shape.kind === 'sphere') return (4 / 3) * Math.PI * (sx / 2) * (sy / 2) * (sz / 2);
  const model = heightfieldModel(shape);
  const steps = 40;
  let volume = 0;
  for (let j = 0; j < steps; j++)
    for (let i = 0; i < steps; i++)
      volume +=
        model.height(((i + 0.5) / steps) * sx, ((j + 0.5) / steps) * sy) *
        (sx / steps) *
        (sy / steps);
  return volume;
}

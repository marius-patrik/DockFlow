import type { CadSketchEntity } from '../../cad-types';
import type { SketchPoint } from './part-01';
import { rotateEntities } from './rotate-entities';

export function circularPattern(
  entities: CadSketchEntity[],
  centre: SketchPoint,
  count: number,
  totalAngleDeg = 360,
): CadSketchEntity[] {
  const n = Math.max(1, Math.min(360, Math.round(count)));
  const step = totalAngleDeg >= 360 ? 360 / n : totalAngleDeg / Math.max(1, n - 1);
  return Array.from({ length: n }, (_, i) => rotateEntities(entities, centre, step * i)).flat();
}

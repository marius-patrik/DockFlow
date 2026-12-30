import type { CadSketchEntity } from '../../cad-types';
import { add } from './add';
import { mapEntity } from './map-entity';
import type { SketchPoint } from './part-01';
import { scalePt } from './scale-pt';
import { sub } from './sub';

/** Scale about a centre; factor or reference-dimension ratio. */
export function scaleEntities(
  entities: CadSketchEntity[],
  centre: SketchPoint,
  factor: number,
): CadSketchEntity[] {
  return entities.map((e) => {
    const scaled = mapEntity(e, (p) => add(centre, scalePt(sub(p, centre), factor)));
    return scaled.type === 'circle'
      ? { ...scaled, r: Math.abs(e.type === 'circle' ? e.r * factor : scaled.r) }
      : scaled;
  });
}

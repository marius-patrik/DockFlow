import type { CadSketchEntity } from '../../cad-types';
import { add } from './add';
import { dot } from './dot';
import { mapEntity } from './map-entity';
import type { SketchPoint } from './part-01';
import { scalePt } from './scale-pt';
import { sub } from './sub';
import { unit } from './unit';

export function mirrorEntities(
  entities: CadSketchEntity[],
  axisA: SketchPoint,
  axisB: SketchPoint,
): CadSketchEntity[] {
  const dir = unit(sub(axisB, axisA));
  const reflect = (p: SketchPoint): SketchPoint => {
    const proj = add(axisA, scalePt(dir, dot(sub(p, axisA), dir)));
    return sub(scalePt(proj, 2), p);
  };
  return entities.map((e) => mapEntity(e, reflect));
}

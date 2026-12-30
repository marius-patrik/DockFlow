import type { CadSketchEntity } from '../../cad-types';
import { add } from './add';
import { mapEntity } from './map-entity';
import type { SketchPoint } from './part-01';
import { scalePt } from './scale-pt';

export const moveCopyEntities = (
  entities: CadSketchEntity[],
  delta: SketchPoint,
  copies = 1,
): CadSketchEntity[] =>
  Array.from({ length: Math.max(1, copies) }, (_, i) =>
    entities.map((e) => mapEntity(e, (p) => add(p, scalePt(delta, i + 1)))),
  ).flat();

import type { CadSketchEntity } from '../../cad-types';
import { mapEntity } from './map-entity';
import type { SketchPoint } from './part-01';
import { rotatePt } from './rotate-pt';

export const rotateEntities = (
  entities: CadSketchEntity[],
  centre: SketchPoint,
  angleDeg: number,
): CadSketchEntity[] => entities.map((e) => mapEntity(e, (p) => rotatePt(p, centre, angleDeg)));

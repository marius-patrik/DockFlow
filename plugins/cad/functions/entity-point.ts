import type { CadPointRef, CadSketchEntity } from '../cad-types';
import { arcCentre } from './arc-centre';
import type { SketchPoint } from './sketch-dimensions';

/** Named point of an entity, mirroring the solver's point model. */
export function entityPoint(entity: CadSketchEntity, point: CadPointRef['point']): SketchPoint {
  if (entity.type === 'line') {
    if (point === 'start') return [entity.x1, entity.y1];
    if (point === 'end') return [entity.x2, entity.y2];
    return [(entity.x1 + entity.x2) / 2, (entity.y1 + entity.y2) / 2];
  }
  if (entity.type === 'arc') {
    if (point === 'start') return [entity.x1, entity.y1];
    if (point === 'end') return [entity.x2, entity.y2];
    if (point === 'mid') return [entity.xm, entity.ym];
    return arcCentre(entity);
  }
  return [entity.cx, entity.cy];
}

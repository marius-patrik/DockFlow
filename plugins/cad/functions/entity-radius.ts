import type { CadSketchEntity } from '../cad-types';
import { arcCentre } from './arc-centre';

export function entityRadius(entity: CadSketchEntity): number {
  if (entity.type === 'circle') return Math.abs(entity.r);
  if (entity.type === 'arc') {
    const c = arcCentre(entity);
    return Math.hypot(entity.x1 - c[0], entity.y1 - c[1]);
  }
  return Math.hypot(entity.x2 - entity.x1, entity.y2 - entity.y1) / 2;
}

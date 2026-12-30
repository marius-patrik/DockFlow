import type { CadSketchEntity } from '../../cad-types';
import type { SketchPoint } from './part-01';

export function entityMidpoint(e: CadSketchEntity): SketchPoint {
  if (e.type === 'circle') return [e.cx, e.cy];
  if (e.type === 'arc') return [e.xm, e.ym];
  return [(e.x1 + e.x2) / 2, (e.y1 + e.y2) / 2];
}

import type { CadSketchEntity } from '../../cad-types';
import type { SketchPoint } from './part-01';

export function entityEndpoints(e: CadSketchEntity): SketchPoint[] {
  if (e.type === 'circle') return [];
  return [
    [e.x1, e.y1],
    [e.x2, e.y2],
  ];
}

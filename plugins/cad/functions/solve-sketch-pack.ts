import type { CadSketchEntity } from '../cad-types';

export function pack(entities: CadSketchEntity[]): number[] {
  const params: number[] = [];
  for (const entity of entities) {
    if (entity.type === 'line') params.push(entity.x1, entity.y1, entity.x2, entity.y2);
    else if (entity.type === 'arc')
      params.push(entity.x1, entity.y1, entity.xm, entity.ym, entity.x2, entity.y2);
    else params.push(entity.cx, entity.cy, entity.r);
  }
  return params;
}

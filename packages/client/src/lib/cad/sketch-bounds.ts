import type { CadSketchEntity } from '../cad-types';

/** Sketch profile bounding box (the base flange footprint). */
export function sketchBounds(entities: CadSketchEntity[]): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const eat = (x: number, y: number) => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  };
  for (const entity of entities) {
    if (entity.type === 'circle') {
      eat(entity.cx - entity.r, entity.cy - entity.r);
      eat(entity.cx + entity.r, entity.cy + entity.r);
    } else {
      eat(entity.x1, entity.y1);
      eat(entity.x2, entity.y2);
      if (entity.type === 'arc') eat(entity.xm, entity.ym);
    }
  }
  if (!Number.isFinite(minX)) throw new Error('sketch has no entities for a flat pattern');
  return { minX, minY, maxX, maxY };
}

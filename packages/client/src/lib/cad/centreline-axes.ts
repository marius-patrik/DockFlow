import type { CadSketchEntity } from '../cad-types';
import type { SketchPoint } from './sketch-geometry';

/** Centreline entities as revolve/pattern axis candidates. */
export function centrelineAxes(
  entities: CadSketchEntity[],
): Array<{ index: number; a: SketchPoint; b: SketchPoint }> {
  const axes: Array<{ index: number; a: SketchPoint; b: SketchPoint }> = [];
  entities.forEach((e, index) => {
    if (e.role === 'centreline' && e.type === 'line')
      axes.push({ index, a: [e.x1, e.y1], b: [e.x2, e.y2] });
  });
  return axes;
}

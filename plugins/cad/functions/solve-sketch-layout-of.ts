import type { CadSketchEntity } from '../cad-types';
import type { Layout } from './solve-sketch';

export function layoutOf(entities: CadSketchEntity[]): Layout {
  const offsets: number[] = [];
  let count = 0;
  for (const entity of entities) {
    offsets.push(count);
    count += entity.type === 'line' ? 4 : entity.type === 'arc' ? 6 : 3;
  }
  return { offsets, count };
}

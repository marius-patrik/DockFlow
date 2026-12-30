import type { CadSketchEntity } from '../../cad-types';
import { add } from './add';
import { mapEntity } from './map-entity';
import type { SketchPoint } from './part-01';

export function rectangularPattern(
  entities: CadSketchEntity[],
  columns: number,
  rows: number,
  spacing: SketchPoint,
): CadSketchEntity[] {
  const out: CadSketchEntity[] = [];
  for (let r = 0; r < Math.max(1, rows); r++) {
    for (let c = 0; c < Math.max(1, columns); c++) {
      out.push(
        ...entities.map((e) => mapEntity(e, (p) => add(p, [c * spacing[0], r * spacing[1]]))),
      );
    }
  }
  return out;
}

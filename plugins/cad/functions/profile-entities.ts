import type { CadSketchEntity } from '../cad-types';

/** Profile geometry only — construction/centreline/reference out. */
export function profileEntities(entities: CadSketchEntity[]): CadSketchEntity[] {
  return entities.filter((e) => (e.role ?? 'normal') === 'normal');
}

import type { CadProjectedEntity } from './viewport-interaction';
import { mergeSelection } from './viewport-interaction-merge-selection';
import { pointInPolygon } from './viewport-interaction-point-in-polygon';

export function lassoSelect(
  entities: CadProjectedEntity[],
  polygon: Array<{ x: number; y: number }>,
  current: string[] = [],
  mode: 'replace' | 'add' | 'remove' = 'replace',
): string[] {
  const hit = entities.filter((entity) => pointInPolygon(entity, polygon)).map((e) => e.id);
  return mergeSelection(current, hit, mode);
}

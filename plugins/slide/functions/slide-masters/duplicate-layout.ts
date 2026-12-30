import type { SlideDeck } from '../slide-model';
import { ensureMasters } from './ensure-masters';
import { insertLayout } from './insert-layout';

export function duplicateLayout(deck: SlideDeck, masterId: string, layoutId: string): SlideDeck {
  const withMasters = ensureMasters(deck);
  const master = withMasters.masters.find((m) => m.id === masterId);
  const source = master?.layouts.find((l) => l.id === layoutId);
  if (!source) return withMasters;
  return insertLayout(withMasters, masterId, `${source.name} copy`, layoutId);
}

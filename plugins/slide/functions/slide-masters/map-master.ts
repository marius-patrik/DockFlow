import type { SlideDeck, SlideMaster } from '../slide-model';
import { ensureMasters } from './ensure-masters';

export function mapMaster(deck: SlideDeck, masterId: string, fn: (m: SlideMaster) => SlideMaster) {
  const withMasters = ensureMasters(deck);
  return {
    ...withMasters,
    masters: withMasters.masters.map((m) => (m.id === masterId ? fn(m) : m)),
  };
}

import type { SlideDeck } from '../slide-model';
import { applyMaster } from './apply-master';
import { ensureMasters } from './ensure-masters';

/** Propagate master/layout edits to every slide using that master. */
export function propagateMaster(deck: SlideDeck, masterId: string): SlideDeck {
  const withMasters = ensureMasters(deck);
  const master = withMasters.masters.find((m) => m.id === masterId);
  if (!master) return withMasters;
  const ids = withMasters.slides
    .filter(
      (s) => s.masterId === masterId || (!s.masterId && withMasters.activeMasterId === masterId),
    )
    .map((s) => s.id);
  return applyMaster(withMasters, masterId, ids);
}

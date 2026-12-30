import type { SlideDeck } from '../slide-model';
import { ensureMasters } from './ensure-masters';

/** Delete a master; refused for preserved/last. Slides fall back. */
export function deleteMaster(deck: SlideDeck, masterId: string): SlideDeck {
  const withMasters = ensureMasters(deck);
  const target = withMasters.masters.find((m) => m.id === masterId);
  if (!target || target.preserve || withMasters.masters.length <= 1) return withMasters;
  const masters = withMasters.masters.filter((m) => m.id !== masterId);
  return {
    ...withMasters,
    masters,
    activeMasterId:
      withMasters.activeMasterId === masterId ? (masters[0]?.id ?? '') : withMasters.activeMasterId,
    slides: withMasters.slides.map((s) =>
      s.masterId === masterId ? { ...s, masterId: masters[0]?.id ?? '', layoutId: '' } : s,
    ),
  };
}

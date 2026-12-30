import type { SlideDeck } from '../slide-model';
import { backgroundStyle12 } from './background-style12';
import { ensureMasters } from './ensure-masters';
import { mapMaster } from './map-master';
import { propagateMaster } from './propagate-master';

export function applyMasterBackgroundStyle(
  deck: SlideDeck,
  masterId: string,
  style: number,
): SlideDeck {
  const withMasters = ensureMasters(deck);
  const master = withMasters.masters.find((m) => m.id === masterId);
  if (!master) return withMasters;
  const fill = backgroundStyle12(master.theme, style);
  const next = mapMaster(withMasters, masterId, (m) => ({
    ...m,
    theme: { ...m.theme, backgroundStyle: `style-${style}` },
    backgroundFill: fill ?? m.backgroundFill,
  }));
  return propagateMaster(next, masterId);
}

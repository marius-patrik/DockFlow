import type { SlideDeck } from '../slide-model';
import { ensureMasters } from './ensure-masters';
import { makeMaster } from './make-master';

export function insertMaster(deck: SlideDeck, name = 'Slide master'): SlideDeck {
  const withMasters = ensureMasters(deck);
  if (withMasters.masters.length >= 20) return withMasters;
  const master = makeMaster(withMasters.theme, name);
  return { ...withMasters, masters: [...withMasters.masters, master], activeMasterId: master.id };
}

import type { SlideDeck } from '../slide-model';
import { deleteMaster } from './delete-master';
import { ensureMasters } from './ensure-masters';

export function deleteUnusedMasters(deck: SlideDeck): SlideDeck {
  let next = ensureMasters(deck);
  const used = new Set(next.slides.map((s) => s.masterId).filter(Boolean));
  if (!used.size) used.add(next.activeMasterId);
  for (const master of [...next.masters])
    if (!used.has(master.id) && !master.preserve) next = deleteMaster(next, master.id);
  return next;
}

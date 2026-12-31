import { type SlideDeck, slideNotesMasterSchema } from '../slide-model';
import { ensureNotesMaster } from './ensure-notes-master';

export function updateNotesMaster(
  deck: SlideDeck,
  patch: Partial<SlideDeck['notesMaster']>,
): SlideDeck {
  const next = ensureNotesMaster(deck);
  return {
    ...next,
    notesMaster: slideNotesMasterSchema.parse({ ...next.notesMaster, ...patch }),
  };
}

import { type SlideDeck, slideHandoutMasterSchema } from '../slide-model';
import { ensureHandoutMaster } from './ensure-handout-master';

export function updateHandoutMaster(
  deck: SlideDeck,
  patch: Partial<SlideDeck['handoutMaster']>,
): SlideDeck {
  const next = ensureHandoutMaster(deck);
  return {
    ...next,
    handoutMaster: slideHandoutMasterSchema.parse({ ...next.handoutMaster, ...patch }),
  };
}

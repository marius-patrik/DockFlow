import { newSlideId, type SlideDeck, slideMasterSchema } from '../slide-model';
import { ensureMasters } from './ensure-masters';

export function duplicateMaster(deck: SlideDeck, masterId: string): SlideDeck {
  const withMasters = ensureMasters(deck);
  const source = withMasters.masters.find((m) => m.id === masterId);
  if (!source || withMasters.masters.length >= 20) return withMasters;
  const copy = slideMasterSchema.parse({
    ...structuredClone(source),
    id: newSlideId(),
    name: `${source.name} copy`,
    layouts: source.layouts.map((l) => ({
      ...structuredClone(l),
      id: newSlideId(),
      placeholders: l.placeholders.map((p) => ({ ...p, id: newSlideId() })),
    })),
  });
  return { ...withMasters, masters: [...withMasters.masters, copy], activeMasterId: copy.id };
}

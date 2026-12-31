import type { SlideDeck } from '../slide-model';
import { mapMaster } from './map-master';

export function renameLayout(
  deck: SlideDeck,
  masterId: string,
  layoutId: string,
  name: string,
): SlideDeck {
  return mapMaster(deck, masterId, (master) => ({
    ...master,
    layouts: master.layouts.map((l) =>
      l.id === layoutId ? { ...l, name: name.trim().slice(0, 100) || l.name } : l,
    ),
  }));
}

import type { SlideDeck } from '../slide-model';
import { mapMaster } from './map-master';

export function setLayoutGallery(
  deck: SlideDeck,
  masterId: string,
  layoutId: string,
  show: boolean,
): SlideDeck {
  return mapMaster(deck, masterId, (master) => ({
    ...master,
    layouts: master.layouts.map((l) => (l.id === layoutId ? { ...l, showInGallery: show } : l)),
  }));
}

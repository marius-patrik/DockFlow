import type { SlideDeck, SlideLayoutDef } from '../slide-model';
import { mapMaster } from './map-master';

export function mapLayout(
  deck: SlideDeck,
  masterId: string,
  layoutId: string,
  fn: (l: SlideLayoutDef) => SlideLayoutDef,
): SlideDeck {
  return mapMaster(deck, masterId, (master) => ({
    ...master,
    layouts: master.layouts.map((l) => (l.id === layoutId ? fn(l) : l)),
  }));
}

import type { SlideDeck } from '../slide-model';
import { mapMaster } from './map-master';

export function setMasterPreserve(deck: SlideDeck, masterId: string, preserve: boolean): SlideDeck {
  return mapMaster(deck, masterId, (m) => ({ ...m, preserve }));
}

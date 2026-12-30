import type { SlideDeck } from '../slide-model';
import { mapMaster } from './map-master';

export function renameMaster(deck: SlideDeck, masterId: string, name: string): SlideDeck {
  return mapMaster(deck, masterId, (m) => ({ ...m, name: name.trim().slice(0, 100) || m.name }));
}

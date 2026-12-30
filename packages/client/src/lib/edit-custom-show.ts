import { createCustomShow } from './create-custom-show';
import type { SlideDeck } from './slide-model';

export function editCustomShow(deck: SlideDeck, name: string, slideIds: string[]): SlideDeck {
  return createCustomShow(deck, name, slideIds);
}

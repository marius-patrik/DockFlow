import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import { createCustomShow } from './create-custom-show';

export function editCustomShow(deck: SlideDeck, name: string, slideIds: string[]): SlideDeck {
  return createCustomShow(deck, name, slideIds);
}

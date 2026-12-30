import { createCustomShow } from './create-custom-show';
import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

export function editCustomShow(deck: SlideDeck, name: string, slideIds: string[]): SlideDeck {
  return createCustomShow(deck, name, slideIds);
}

import { applyTransition } from './apply-transition';
import { blankTransition } from './blank-transition';
import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

export function removeTransition(deck: SlideDeck, slideIndex: number): SlideDeck {
  return applyTransition(deck, slideIndex, blankTransition());
}

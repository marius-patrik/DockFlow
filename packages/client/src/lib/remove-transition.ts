import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import { applyTransition } from './apply-transition';
import { blankTransition } from './blank-transition';

export function removeTransition(deck: SlideDeck, slideIndex: number): SlideDeck {
  return applyTransition(deck, slideIndex, blankTransition());
}

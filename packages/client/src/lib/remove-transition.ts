import { applyTransition } from './apply-transition';
import { blankTransition } from './blank-transition';
import type { SlideDeck } from './slide-model';

export function removeTransition(deck: SlideDeck, slideIndex: number): SlideDeck {
  return applyTransition(deck, slideIndex, blankTransition());
}

import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import { applyTransition } from './apply-transition';
import { clampIndex } from './slide-transitions';

/** Transition painter: copy effect + timing from one slide to another. */
export function paintTransition(deck: SlideDeck, fromIndex: number, toIndex: number): SlideDeck {
  const from = deck.slides[clampIndex(deck, fromIndex)];
  if (!from) return deck;
  return applyTransition(deck, toIndex, from.transition);
}

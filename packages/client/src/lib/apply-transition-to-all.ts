import { normalizeTransition } from './normalize-transition';
import type { SlideDeck, SlideTransition } from '@dockflow/plugin-slide/functions/slide-model';

export function applyTransitionToAll(deck: SlideDeck, transition: SlideTransition): SlideDeck {
  const t = normalizeTransition(transition);
  return { ...deck, slides: deck.slides.map((s) => ({ ...s, transition: t })) };
}

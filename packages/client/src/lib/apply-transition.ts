import { normalizeTransition } from './normalize-transition';
import type { SlideDeck, SlideTransition } from '@dockflow/plugin-slide/functions/slide-model';
import { clampIndex } from './slide-transitions';

export function applyTransition(
  deck: SlideDeck,
  slideIndex: number,
  transition: SlideTransition,
): SlideDeck {
  const i = clampIndex(deck, slideIndex);
  const t = normalizeTransition(transition);
  return { ...deck, slides: deck.slides.map((s, j) => (j === i ? { ...s, transition: t } : s)) };
}

import type { SlideDeck, SlideTransition } from '@dockflow/plugin-slide/functions/slide-model';
import { normalizeTransition } from './normalize-transition';
import { clampIndex } from './slide-transitions';

/** Apply to every slide sharing the target slide's section name
 * (unnamed section = just that slide). */
export function applyTransitionToSection(
  deck: SlideDeck,
  slideIndex: number,
  transition: SlideTransition,
): SlideDeck {
  const i = clampIndex(deck, slideIndex);
  const section = deck.slides[i]?.section ?? '';
  const t = normalizeTransition(transition);
  return {
    ...deck,
    slides: deck.slides.map((s, j) =>
      section && s.section === section
        ? { ...s, transition: t }
        : j === i
          ? { ...s, transition: t }
          : s,
    ),
  };
}

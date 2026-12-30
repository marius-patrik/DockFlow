import { normalizeShowSettings } from './normalize-show-settings';
import type { SlideDeck } from './slide-model';
import type { RehearseSession } from './slide-show';

export function rehearseKeep(deck: SlideDeck, session: RehearseSession): SlideDeck {
  return {
    ...deck,
    slides: deck.slides.map((slide, i) => {
      const ms = session.timings[i];
      if (ms === undefined) return slide;
      return {
        ...slide,
        transition: { ...slide.transition, advanceAfterMs: Math.round(ms) },
      };
    }),
    showSettings: { ...normalizeShowSettings(deck.showSettings), useTimings: true },
  };
}

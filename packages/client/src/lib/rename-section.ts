import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import { normalizeViewSettings } from './normalize-view-settings';
import { setViewSettings } from './set-view-settings';

export function renameSection(deck: SlideDeck, from: string, to: string): SlideDeck {
  const clean = to.trim().slice(0, 100);
  if (!clean) return deck;
  const s = normalizeViewSettings(deck.viewSettings);
  const renamed = {
    ...deck,
    slides: deck.slides.map((slide) =>
      (slide.section || 'Default Section') === from ? { ...slide, section: clean } : slide,
    ),
  };
  return setViewSettings(renamed, {
    collapsedSections: s.collapsedSections.map((n) => (n === from ? clean : n)),
  });
}

import { sectionList } from './section-list';
import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

/** Move a whole section (its slides keep relative order) up/down. */
export function moveSection(deck: SlideDeck, name: string, direction: 1 | -1): SlideDeck {
  const sections = sectionList(deck);
  const idx = sections.findIndex((s) => s.name === name);
  const swap = idx + direction;
  if (idx < 0 || swap < 0 || swap >= sections.length) return deck;
  const order = sections.map((s) => s.name);
  [order[idx], order[swap]] = [order[swap]!, order[idx]!];
  const slides = order.flatMap((n) =>
    deck.slides.filter((slide) => (slide.section || 'Default Section') === n),
  );
  return { ...deck, slides };
}

import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import { normalizeShowSettings } from './normalize-show-settings';

/** Ordered slide indexes the show plays; hidden excluded. */
export function showSequence(deck: SlideDeck): number[] {
  const s = normalizeShowSettings(deck.showSettings);
  let indexes = deck.slides.map((_, i) => i);
  if (s.slidesMode === 'range')
    indexes = indexes.filter((i) => i + 1 >= s.rangeFrom && i + 1 <= s.rangeTo);
  else if (s.slidesMode === 'custom') {
    const show = deck.customShows.find((c) => c.name === s.customShowName);
    if (show)
      indexes = show.slideIds
        .map((id) => deck.slides.findIndex((sl) => sl.id === id))
        .filter((i) => i >= 0);
  }
  const visible = indexes.filter((i) => !deck!.slides[i]!.hidden);
  return visible.length ? visible : indexes.slice(0, 1);
}

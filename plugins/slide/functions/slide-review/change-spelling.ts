import type { SlideDeck } from '../slide-model';
import { mapDeckText } from './map-deck-text';
import { replaceWord } from './replace-word';

/** Change one occurrence (first) or every occurrence deck-wide. */
export function changeSpelling(deck: SlideDeck, from: string, to: string, all: boolean): SlideDeck {
  if (!from.trim() || !to.trim()) return deck;
  if (all) return mapDeckText(deck, (t) => replaceWord(t, from, to, true));
  let done = false;
  return mapDeckText(deck, (t) => {
    if (done) return t;
    const next = replaceWord(t, from, to, false);
    if (next !== t) done = true;
    return next;
  });
}

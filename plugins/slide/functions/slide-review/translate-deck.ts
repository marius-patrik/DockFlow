import type { SlideDeck } from '../slide-model';
import { mapDeckText } from './map-deck-text';
import { translateText } from './translate-text';

export function translateDeck(deck: SlideDeck, from: string, to: string): SlideDeck {
  return mapDeckText(deck, (t) => translateText(t, from, to));
}

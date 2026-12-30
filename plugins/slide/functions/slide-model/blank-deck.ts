import { blankSlide } from './blank-slide';
import { type SlideDeck, slideDeckSchema } from './part-02';

export function blankDeck(): SlideDeck {
  return slideDeckSchema.parse({
    title: 'Untitled presentation',
    slides: [blankSlide('Untitled presentation')],
  });
}

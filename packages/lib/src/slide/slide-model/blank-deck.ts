import { blankSlide } from '@dockflow/lib/slide/slide-model/blank-slide';
import { type SlideDeck, slideDeckSchema } from '@dockflow/lib/slide/slide-model/part-02';

export function blankDeck(): SlideDeck {
  return slideDeckSchema.parse({
    title: 'Untitled presentation',
    slides: [blankSlide('Untitled presentation')],
  });
}

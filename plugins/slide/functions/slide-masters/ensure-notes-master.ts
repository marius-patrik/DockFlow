import { SLIDE_FONT_SIZE } from '../slide-font';
import { type SlideDeck, slideNotesMasterSchema, slidePlaceholderSchema } from '../slide-model';
import { masterPlaceholders } from './master-placeholders';

export function ensureNotesMaster(deck: SlideDeck): SlideDeck {
  if (deck.notesMaster.placeholders.length) return deck;
  return {
    ...deck,
    notesMaster: slideNotesMasterSchema.parse({
      ...deck.notesMaster,
      theme: deck.theme,
      placeholders: [
        slidePlaceholderSchema.parse({
          id: 'notes-slide-image',
          type: 'picture',
          prompt: 'Slide image',
          x: 2.7,
          y: 0.6,
          w: 8,
          h: 4.5,
          fontSize: SLIDE_FONT_SIZE.body,
        }),
        slidePlaceholderSchema.parse({
          id: 'notes-body',
          type: 'body',
          prompt: 'Click to edit notes text styles',
          x: 1.7,
          y: 5.4,
          w: 10,
          h: 1.4,
          fontSize: SLIDE_FONT_SIZE.body,
        }),
        ...masterPlaceholders(['date', 'footer', 'slideNumber']),
      ],
    }),
  };
}

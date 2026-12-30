import { type SlideDeck, slideHandoutMasterSchema } from '../slide-model';
import { masterPlaceholders } from './master-placeholders';

export function ensureHandoutMaster(deck: SlideDeck): SlideDeck {
  if (deck.handoutMaster.placeholders.length) return deck;
  return {
    ...deck,
    handoutMaster: slideHandoutMasterSchema.parse({
      ...deck.handoutMaster,
      theme: deck.theme,
      placeholders: masterPlaceholders(['date', 'footer', 'slideNumber']),
    }),
  };
}

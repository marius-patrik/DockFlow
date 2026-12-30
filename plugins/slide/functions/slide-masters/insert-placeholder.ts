import {
  newSlideId,
  type SlideDeck,
  type SlidePlaceholderType,
  slidePlaceholderSchema,
} from '../slide-model';
import { mapLayout } from './map-layout';
import { PROMPTS } from './part-01';

export function insertPlaceholder(
  deck: SlideDeck,
  masterId: string,
  layoutId: string,
  type: SlidePlaceholderType,
): SlideDeck {
  return mapLayout(deck, masterId, layoutId, (layout) =>
    layout.placeholders.length >= 50
      ? layout
      : {
          ...layout,
          placeholders: [
            ...layout.placeholders,
            slidePlaceholderSchema.parse({
              id: newSlideId(),
              type,
              prompt: PROMPTS[type],
              x: type === 'date' || type === 'footer' ? 0.7 : 4.7,
              y: type === 'date' || type === 'footer' || type === 'slideNumber' ? 6.9 : 2.6,
              w: type === 'slideNumber' ? 1.5 : 4,
              h: 0.6,
              fontSize: type === 'title' ? 40 : 18,
            }),
          ],
        },
  );
}

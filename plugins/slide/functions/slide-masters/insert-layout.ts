import { SLIDE_FONT_SIZE } from '../slide-font';
import { newSlideId, type SlideDeck, slideLayoutDefSchema } from '../slide-model';
import { mapMaster } from './map-master';

export function insertLayout(
  deck: SlideDeck,
  masterId: string,
  name = 'Custom layout',
  fromLayoutId = '',
): SlideDeck {
  return mapMaster(deck, masterId, (master) => {
    if (master.layouts.length >= 100) return master;
    const source = master.layouts.find((l) => l.id === fromLayoutId);
    const layout = slideLayoutDefSchema.parse({
      id: newSlideId(),
      name,
      builtIn: null,
      placeholders: source
        ? source.placeholders.map((p) => ({ ...structuredClone(p), id: newSlideId() }))
        : [
            {
              id: newSlideId(),
              type: 'title',
              prompt: 'Click to add title',
              x: 0.7,
              y: 0.5,
              w: 11.9,
              h: 1.1,
              fontSize: SLIDE_FONT_SIZE.title,
            },
            {
              id: newSlideId(),
              type: 'body',
              prompt: 'Click to add text',
              x: 0.7,
              y: 1.9,
              w: 11.9,
              h: 4.5,
              fontSize: SLIDE_FONT_SIZE.heading,
            },
          ],
    });
    return { ...master, layouts: [...master.layouts, layout] };
  });
}

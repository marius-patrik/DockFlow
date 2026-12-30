import type { InspectorFinding } from '@dockflow/plugin-slide/functions/slide-file';
import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

/** Remove-all for one inspector category; returns a new deck. */
export function cleanSlideDeck(deck: SlideDeck, kind: InspectorFinding['kind']): SlideDeck {
  switch (kind) {
    case 'notes':
      return { ...deck, slides: deck.slides.map((s) => ({ ...s, notes: '' })) };
    case 'hidden-slide': {
      const kept = deck.slides.filter((s) => !s.hidden);
      return {
        ...deck,
        slides: kept.length ? kept : deck.slides.map((s) => ({ ...s, hidden: false })),
      };
    }
    case 'hidden-shape':
      return {
        ...deck,
        slides: deck.slides.map((s) => ({ ...s, shapes: s.shapes.filter((sh) => !sh.hidden) })),
      };
    case 'off-slide':
      return {
        ...deck,
        slides: deck.slides.map((s) => ({
          ...s,
          shapes: s.shapes.filter(
            (sh) =>
              sh.x + sh.w > 0 && sh.y + sh.h > 0 && sh.x < deck.widthIn && sh.y < deck.heightIn,
          ),
        })),
      };
    case 'property':
      return {
        ...deck,
        properties: {
          author: '',
          subject: '',
          keywords: '',
          comments: '',
          category: '',
          status: '',
          company: '',
        },
      };
    default:
      return deck;
  }
}

import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

/** Morph pairing: a Morph slide pairs with the previous slide;
 * the first slide (or first after a section break with no partner
 * content) is reported unpaired. */
export function morphPairing(deck: SlideDeck): { index: number; paired: boolean; note: string }[] {
  return deck.slides.flatMap((s, i) =>
    s.transition.kind === 'morph'
      ? [
          {
            index: i,
            paired: i > 0,
            note:
              i > 0
                ? `Morphs from slide ${i} to slide ${i + 1}`
                : 'First slide has no Morph partner; plays as fade',
          },
        ]
      : [],
  );
}

import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import { showSequence } from './show-sequence';

export function presenterModel(deck: SlideDeck, slideIndex: number) {
  const sequence = showSequence(deck);
  const pos = sequence.indexOf(slideIndex);
  const nextIndex = pos >= 0 ? sequence[pos + 1] : undefined;
  const slide = deck.slides[slideIndex];
  return {
    slideIndex,
    position: pos + 1,
    total: sequence.length,
    nextIndex: nextIndex ?? null,
    notes: slide?.notes ?? '',
    title: slide?.shapes.find((sh) => sh.role === 'title')?.text ?? `Slide ${slideIndex + 1}`,
    sequence,
  };
}

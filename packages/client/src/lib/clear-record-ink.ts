import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

export function clearRecordInk(deck: SlideDeck, slideIndex?: number): SlideDeck {
  return {
    ...deck,
    slides: deck.slides.map((slide, i) =>
      slideIndex === undefined || i === slideIndex
        ? { ...slide, recording: { ...slide.recording, strokes: [] } }
        : slide,
    ),
  };
}

import type { SlideDeck } from './slide-model';

export function clearNarration(deck: SlideDeck, slideIndex?: number): SlideDeck {
  return {
    ...deck,
    slides: deck.slides.map((slide, i) =>
      slideIndex === undefined || i === slideIndex
        ? {
            ...slide,
            recording: {
              ...slide.recording,
              narrationDataUrl: '',
              narrationMime: '',
              narrationDurationMs: 0,
              recordedAt: '',
            },
          }
        : slide,
    ),
  };
}

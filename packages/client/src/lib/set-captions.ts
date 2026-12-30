import type { SlideCaptionCue, SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import { mapSlide } from './slide-record-map-slide';

export function setCaptions(
  deck: SlideDeck,
  slideIndex: number,
  captions: SlideCaptionCue[],
): SlideDeck {
  return mapSlide(deck, slideIndex, (slide) => ({
    ...slide,
    recording: { ...slide.recording, captions: captions.slice(0, 1_000) },
  }));
}

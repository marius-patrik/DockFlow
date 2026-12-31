import type { SlideCaptionCue, SlideDeck } from '@dockflow/lib/slide/slide-model';
import { mapSlide } from '@dockflow/lib/slide-record-map-slide';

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

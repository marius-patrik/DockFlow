import type { SlideDeck } from '@dockflow/lib/slide/slide-model';
import { mapSlide } from '@dockflow/lib/slide-record-map-slide';

export function editCaption(
  deck: SlideDeck,
  slideIndex: number,
  cueIndex: number,
  text: string,
): SlideDeck {
  return mapSlide(deck, slideIndex, (slide) => ({
    ...slide,
    recording: {
      ...slide.recording,
      captions: slide.recording.captions.map((cue, i) =>
        i === cueIndex ? { ...cue, text: text.slice(0, 500) } : cue,
      ),
    },
  }));
}

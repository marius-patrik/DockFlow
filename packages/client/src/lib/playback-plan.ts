import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { validateTrim } from './validate-trim';

export function playbackPlan(shape: SlideShape) {
  const trim = validateTrim(shape);
  return {
    start: shape.mediaStart,
    autoplay: shape.mediaStart === 'automatically',
    inClickSequence: shape.mediaStart === 'inClickSequence',
    loop: shape.mediaLoop,
    rewindAfterPlaying: shape.mediaRewind,
    hideWhenNotPlaying: shape.mediaHideWhenNotPlaying,
    playAcrossSlides: shape.mediaPlayAcrossSlides,
    volume: shape.mediaMuted ? 0 : shape.mediaVolume,
    muted: shape.mediaMuted,
    ...trim,
  };
}

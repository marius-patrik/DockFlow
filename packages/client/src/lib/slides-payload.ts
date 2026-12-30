import type { SlideClipboardPayload } from './slide-clipboard';
import type { Slide, SlideTheme } from './slide-model';

export function slidesPayload(slides: Slide[], theme: SlideTheme): SlideClipboardPayload {
  return {
    kind: 'slides',
    slides: slides.map((s) => ({ ...s, shapes: s.shapes.map((sh) => ({ ...sh })) })),
    theme: { ...theme },
  };
}

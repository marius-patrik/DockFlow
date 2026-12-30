import type { SlideClipboardPayload } from '@dockflow/plugin-slide/functions/slide-clipboard';
import { type Slide, type SlideTheme } from '@dockflow/plugin-slide/functions/slide-model';

export function slidesPayload(slides: Slide[], theme: SlideTheme): SlideClipboardPayload {
  return {
    kind: 'slides',
    slides: slides.map((s) => ({ ...s, shapes: s.shapes.map((sh) => ({ ...sh })) })),
    theme: { ...theme },
  };
}

import type { SlideDeck, SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { type AlignMode } from '@dockflow/plugin-slide/functions/slide-operations';

/** Align one shape against the slide (PowerPoint Align relative to slide). */
export function alignShapeToSlide(
  shape: SlideShape,
  deck: Pick<SlideDeck, 'widthIn' | 'heightIn'>,
  mode: AlignMode,
): SlideShape {
  switch (mode) {
    case 'left':
      return { ...shape, x: 0 };
    case 'center':
      return { ...shape, x: (deck.widthIn - shape.w) / 2 };
    case 'right':
      return { ...shape, x: deck.widthIn - shape.w };
    case 'top':
      return { ...shape, y: 0 };
    case 'middle':
      return { ...shape, y: (deck.heightIn - shape.h) / 2 };
    case 'bottom':
      return { ...shape, y: deck.heightIn - shape.h };
  }
}

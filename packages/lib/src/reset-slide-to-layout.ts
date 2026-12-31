import { applyLayoutToSlide } from '@dockflow/lib/apply-layout-to-slide';
import type { Slide, SlideDeck } from '@dockflow/lib/slide/slide-model';

/** Reset a slide to its layout defaults, preserving placeholder text. */
export function resetSlideToLayout(
  slide: Slide,
  deck: Pick<SlideDeck, 'widthIn' | 'heightIn' | 'theme'>,
): Slide {
  const reset = applyLayoutToSlide(slide, slide.layout, deck);
  return { ...reset, background: deck.theme.background };
}

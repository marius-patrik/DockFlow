import { createSlideFromLayout } from './create-slide-from-layout';
import type { Slide, SlideDeck, SlideLayout } from '@dockflow/plugin-slide/functions/slide-model';

/** Re-layout an existing slide, carrying title/body text into the new
 * placeholders and keeping every non-placeholder shape. */
export function applyLayoutToSlide(
  slide: Slide,
  layout: SlideLayout,
  deck: Pick<SlideDeck, 'widthIn' | 'heightIn' | 'theme'>,
): Slide {
  const fresh = createSlideFromLayout(layout, deck);
  const oldTitle = slide.shapes.find((s) => s.role === 'title')?.text;
  const oldBodies = slide.shapes.filter((s) => s.role === 'body').map((s) => s.text);
  let bodyIndex = 0;
  const placeholders = fresh.shapes.map((s) => {
    if (s.role === 'title' && oldTitle) return { ...s, text: oldTitle };
    if (s.role === 'body') {
      const text = oldBodies[bodyIndex];
      if (text) {
        bodyIndex += 1;
        return { ...s, text };
      }
    }
    return s;
  });
  const kept = slide.shapes.filter((s) => s.role === 'none');
  return { ...slide, layout, shapes: [...placeholders, ...kept] };
}

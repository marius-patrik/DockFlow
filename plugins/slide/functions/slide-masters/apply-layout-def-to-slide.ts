import type { Slide, SlideDeck, SlideShape } from '../slide-model';
import { createSlideFromLayoutDef } from './create-slide-from-layout-def';
import { ensureMasters } from './ensure-masters';

/** Switch a slide to a layout definition: map placeholders by type/order,
 * keep non-placeholder shapes and surplus content (no data loss). */
export function applyLayoutDefToSlide(
  deck: SlideDeck,
  slideIndex: number,
  masterId: string,
  layoutId: string,
): SlideDeck {
  const withMasters = ensureMasters(deck);
  const slide = withMasters.slides[slideIndex];
  if (!slide) return withMasters;
  const fresh = createSlideFromLayoutDef(withMasters, masterId, layoutId);
  const oldByRole = (role: string) =>
    slide.shapes.filter((s) => s.role === role && !s.id.startsWith('master-'));
  const queues: Record<string, SlideShape[]> = {
    title: oldByRole('title'),
    body: oldByRole('body'),
    content: oldByRole('content'),
  };
  const used = new Set<string>();
  const mapped = fresh.shapes.map((shape) => {
    if (shape.role === 'none' || shape.id.startsWith('master-')) return shape;
    const old = queues[shape.role]?.shift();
    if (!old) return shape;
    used.add(old.id);
    return { ...shape, text: old.text, kind: old.kind === 'text' ? shape.kind : old.kind };
  });
  const surplus = slide.shapes.filter(
    (s) => !used.has(s.id) && !s.id.startsWith('master-') && (s.role === 'none' || s.text.trim()),
  );
  const next: Slide = {
    ...slide,
    layout: fresh.layout,
    masterId: fresh.masterId,
    layoutId: fresh.layoutId,
    background: fresh.background,
    backgroundFill: fresh.backgroundFill,
    shapes: [
      ...mapped,
      ...surplus.filter((s) => s.role !== 'none'),
      ...surplus.filter((s) => s.role === 'none'),
    ],
  };
  return {
    ...withMasters,
    slides: withMasters.slides.map((s, i) => (i === slideIndex ? next : s)),
  };
}

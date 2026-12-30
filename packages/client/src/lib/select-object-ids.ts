import type { Slide } from '@dockflow/plugin-slide/functions/slide-model';

/** Select Objects: every object (non-placeholder) on the slide. */
export function selectObjectIds(slide: Slide): string[] {
  return slide.shapes.filter((s) => !s.hidden && s.role === 'none').map((s) => s.id);
}

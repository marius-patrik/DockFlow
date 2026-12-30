import type { Slide } from '@dockflow/plugin-slide/functions/slide-model';

/** Ctrl+A context: shapes on the slide (text editing keeps native select). */
export function selectAllShapeIds(slide: Slide): string[] {
  return slide.shapes.filter((s) => !s.hidden).map((s) => s.id);
}

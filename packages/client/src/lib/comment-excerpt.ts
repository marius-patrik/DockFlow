import type { Slide, SlideComment } from '@dockflow/plugin-slide/functions/slide-model';

/** The anchored text excerpt for a text-range comment, '' otherwise. */
export function commentExcerpt(slide: Slide, comment: SlideComment): string {
  if (comment.anchor !== 'textRange') return '';
  const shape = slide.shapes.find((s) => s.id === comment.shapeId);
  return shape ? shape.text.slice(comment.rangeStart, comment.rangeEnd) : '';
}

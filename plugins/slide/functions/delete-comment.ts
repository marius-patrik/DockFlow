import type { Slide } from './slide-model';

export function deleteComment(slide: Slide, commentId: string): Slide {
  return { ...slide, comments: slide.comments.filter((c) => c.id !== commentId) };
}

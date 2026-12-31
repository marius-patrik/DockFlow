import type { Slide } from '@dockflow/plugin-slide/functions/slide-model';

export function setCommentResolved(slide: Slide, commentId: string, resolved: boolean): Slide {
  return {
    ...slide,
    comments: slide.comments.map((c) => (c.id === commentId ? { ...c, resolved } : c)),
  };
}

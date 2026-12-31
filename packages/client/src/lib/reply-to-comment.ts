import { newSlideId, type Slide } from '@dockflow/plugin-slide/functions/slide-model';

export function replyToComment(
  slide: Slide,
  commentId: string,
  author: string,
  body: string,
  now?: string,
): Slide {
  if (!body.trim()) return slide;
  return {
    ...slide,
    comments: slide.comments.map((c) =>
      c.id === commentId
        ? {
            ...c,
            replies: [
              ...c.replies,
              {
                id: newSlideId(),
                author: author.trim().slice(0, 200),
                body: body.trim().slice(0, 4_000),
                createdAt: now ?? new Date().toISOString(),
              },
            ].slice(-200),
          }
        : c,
    ),
  };
}

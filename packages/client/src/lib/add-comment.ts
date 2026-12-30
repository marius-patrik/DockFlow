import type { NewComment } from '@dockflow/plugin-slide/functions/slide-comments-text';
import { newSlideId, type Slide, type SlideComment } from '@dockflow/plugin-slide/functions/slide-model';

export function addComment(slide: Slide, input: NewComment): Slide {
  const body = input.body.trim();
  if (!body) return slide;
  const shape = slide.shapes.find((s) => s.id === input.shapeId);
  const anchor = input.anchor === 'slide' || !shape ? 'slide' : input.anchor;
  const start = Math.max(0, Math.min(input.rangeStart ?? 0, shape?.text.length ?? 0));
  const end = Math.max(start, Math.min(input.rangeEnd ?? start, shape?.text.length ?? 0));
  const comment: SlideComment = {
    id: newSlideId(),
    anchor,
    shapeId: anchor === 'slide' ? '' : (shape?.id ?? ''),
    rangeStart: anchor === 'textRange' ? start : 0,
    rangeEnd: anchor === 'textRange' ? end : 0,
    author: input.author.trim().slice(0, 200),
    body: body.slice(0, 4_000),
    createdAt: input.now ?? new Date().toISOString(),
    resolved: false,
    replies: [],
  };
  return { ...slide, comments: [...slide.comments, comment].slice(-500) };
}

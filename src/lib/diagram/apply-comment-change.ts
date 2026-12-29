import type { DiagramComment, VisualModel } from './types';

export type DiagramCommentChange =
  | { kind: 'add'; comment: DiagramComment }
  | { kind: 'set-resolved'; id: string; resolved: boolean }
  | { kind: 'delete'; id: string };

/** One comment mutation on a diagram model. Blank text is refused
 * (model returned unchanged) so a comment can never be a silent
 * empty entry; deleting the last comment removes the list entirely. */
export function applyDiagramCommentChange(
  model: VisualModel,
  change: DiagramCommentChange,
): VisualModel {
  const comments = model.comments ?? [];
  let next: DiagramComment[];
  if (change.kind === 'add') {
    if (change.comment.text.trim() === '') return model;
    next = [...comments, { ...change.comment, text: change.comment.text.trim().slice(0, 2000) }];
  } else if (change.kind === 'set-resolved') {
    next = comments.map((comment) =>
      comment.id === change.id
        ? { ...comment, resolved: change.resolved ? true : undefined }
        : comment,
    );
  } else {
    next = comments.filter((comment) => comment.id !== change.id);
  }
  return { ...model, comments: next.length > 0 ? next : undefined };
}

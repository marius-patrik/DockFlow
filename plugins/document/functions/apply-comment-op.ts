import { normalizeComment } from './normalize-comment';
import type { CommentOp, DocumentComment } from './review';
import { normalizeReply } from './review-normalize-reply';
import { str } from './review-str';

export function applyCommentOp(comments: DocumentComment[], op: CommentOp): DocumentComment[] {
  const list = comments.map(normalizeComment);
  switch (op.kind) {
    case 'add':
      return [...list, normalizeComment(op.comment)];
    case 'reply':
      return list.map((c) =>
        c.id === op.id ? { ...c, replies: [...c.replies, normalizeReply(op.reply)] } : c,
      );
    case 'edit':
      return list.map((c) => (c.id === op.id ? { ...c, body: str(op.body) } : c));
    case 'resolve':
      return list.map((c) => (c.id === op.id ? { ...c, resolved: op.resolved } : c));
    case 'like':
      return list.map((c) =>
        c.id === op.id
          ? {
              ...c,
              likedBy: c.likedBy.includes(op.author)
                ? c.likedBy.filter((a) => a !== op.author)
                : [...c.likedBy, op.author],
            }
          : c,
      );
    case 'delete':
      return list.filter((c) => c.id !== op.id);
    case 'delete-resolved':
      return list.filter((c) => !c.resolved);
    case 'delete-all':
      return [];
  }
}

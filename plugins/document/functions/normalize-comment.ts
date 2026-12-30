import type { DocumentComment } from './review';
import { arr } from './review-arr';
import { bool } from './review-bool';
import { normalizeReply } from './review-normalize-reply';
import { num } from './review-num';
import { str } from './review-str';

export function normalizeComment(raw: unknown): DocumentComment {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    id: str(r.id, 80) || `comment-${Math.random().toString(36).slice(2, 10)}`,
    author: str(r.author, 120) || 'Anonymous',
    body: str(r.body),
    createdAt: num(r.createdAt, Date.now()),
    resolved: bool(r.resolved),
    likedBy: arr(r.likedBy)
      .map((v) => str(v, 120))
      .filter(Boolean),
    replies: arr(r.replies).map(normalizeReply),
    quote: str(r.quote, 500),
  };
}

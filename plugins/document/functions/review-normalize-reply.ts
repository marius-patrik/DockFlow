import type { CommentReply } from './review';
import { arr } from './review-arr';
import { num } from './review-num';
import { str } from './review-str';

export function normalizeReply(raw: unknown): CommentReply {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    author: str(r.author, 120) || 'Anonymous',
    body: str(r.body),
    createdAt: num(r.createdAt, Date.now()),
    likedBy: arr(r.likedBy)
      .map((v) => str(v, 120))
      .filter(Boolean),
  };
}

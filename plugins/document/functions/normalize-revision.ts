import type { DocumentRevision, RevisionKind } from './review';
import { num } from './review-num';
import { str } from './review-str';

export function normalizeRevision(raw: unknown): DocumentRevision {
  const r = (raw ?? {}) as Record<string, unknown>;
  const kind = (['insert', 'delete', 'format', 'move'] as const).includes(r.kind as RevisionKind)
    ? (r.kind as RevisionKind)
    : 'insert';
  return {
    id: str(r.id, 80) || `rev-${Math.random().toString(36).slice(2, 10)}`,
    kind,
    author: str(r.author, 120) || 'Anonymous',
    createdAt: num(r.createdAt, Date.now()),
    text: str(r.text, 2000),
    detail: str(r.detail, 500),
  };
}

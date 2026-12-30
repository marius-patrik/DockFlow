import {
  COMMENT_MINIMIZE_CLASSIFIERS,
  type CommentMinimizeClassifier,
} from '@dockflow/lib/github-comment-minimize';

/** Normalise a GraphQL minimizedReason ("off-topic", "Off Topic", …). */
export function normalizeMinimizedReason(value: unknown): CommentMinimizeClassifier | null {
  if (typeof value !== 'string') return null;
  const folded = value
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
  return (COMMENT_MINIMIZE_CLASSIFIERS as readonly string[]).includes(folded)
    ? (folded as CommentMinimizeClassifier)
    : null;
}

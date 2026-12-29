/**
 * Comment minimize/hide (Repository slice 47): GitHub's
 * ReportedContentClassifiers and the Minimizable state shape shared by
 * issue/PR comments, inline review comments and discussion comments.
 * Pure + junk-tolerant; the server fetches state, the panel renders it.
 */

/** GitHub ReportedContentClassifiers, in GitHub's own menu order. */
export const COMMENT_MINIMIZE_CLASSIFIERS = [
  'SPAM',
  'ABUSE',
  'OFF_TOPIC',
  'OUTDATED',
  'DUPLICATE',
  'RESOLVED',
] as const;

export type CommentMinimizeClassifier = (typeof COMMENT_MINIMIZE_CLASSIFIERS)[number];

export interface CommentMinimizedState {
  isMinimized: boolean;
  minimizedReason: CommentMinimizeClassifier | null;
  viewerCanMinimize: boolean;
}

export const NOT_MINIMIZED: CommentMinimizedState = {
  isMinimized: false,
  minimizedReason: null,
  viewerCanMinimize: false,
};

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

/** Map a Minimizable GraphQL node (or junk) to the shared state shape. */
export function mapMinimizedState(node: unknown): CommentMinimizedState {
  if (!node || typeof node !== 'object') return { ...NOT_MINIMIZED };
  const record = node as Record<string, unknown>;
  const isMinimized = record.isMinimized === true;
  return {
    isMinimized,
    minimizedReason: isMinimized ? normalizeMinimizedReason(record.minimizedReason) : null,
    viewerCanMinimize: record.viewerCanMinimize === true,
  };
}

/** i18n key suffix for a classifier: OFF_TOPIC → repository.minimize.offTopic. */
export function minimizedReasonKey(classifier: CommentMinimizeClassifier): string {
  return classifier
    .toLowerCase()
    .replace(/_([a-z])/g, (_match, letter: string) => letter.toUpperCase());
}

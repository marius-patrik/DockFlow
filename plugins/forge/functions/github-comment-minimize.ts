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
export { minimizedReasonKey } from '../../../packages/lib/src/github-comment-minimize';

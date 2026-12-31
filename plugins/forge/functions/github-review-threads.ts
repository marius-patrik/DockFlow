/** REST login GitHub accepts to request a Copilot code review. */
export const COPILOT_REVIEWER_LOGIN = 'copilot-pull-request-reviewer[bot]';

export interface ReviewThreadState {
  threadId: string;
  isResolved: boolean;
  isOutdated: boolean;
}

/** GraphQL reviewThreads node shape (comments carry REST database ids). */
export interface ReviewThreadNode {
  id: string;
  isResolved: boolean;
  isOutdated: boolean;
  comments: { nodes: Array<{ databaseId: number | null } | null> };
}

export type GraphqlFn = <T>(query: string, variables: Record<string, unknown>) => Promise<T>;

/** REST reaction contents for review comments, canonical order (slice 46). */
export const REVIEW_COMMENT_REACTIONS = [
  '+1',
  '-1',
  'laugh',
  'hooray',
  'confused',
  'heart',
  'rocket',
  'eyes',
] as const;

export type ReviewCommentReaction = (typeof REVIEW_COMMENT_REACTIONS)[number];

export const REVIEW_REACTION_EMOJI: Record<ReviewCommentReaction, string> = {
  '+1': '👍',
  '-1': '👎',
  laugh: '😄',
  hooray: '🎉',
  confused: '😕',
  heart: '❤️',
  rocket: '🚀',
  eyes: '👀',
};

/** REST `reactions` summary object on a review comment. */
export type ReviewReactionSummary = Partial<Record<ReviewCommentReaction, number>> & {
  total_count?: number;
};
export { isOwnReviewComment } from '../../../packages/lib/src/github-review-threads';
export { suggestionBlock } from '../../../packages/lib/src/github-review-threads';

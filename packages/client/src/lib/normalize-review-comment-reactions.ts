import {
  REVIEW_COMMENT_REACTIONS,
  REVIEW_REACTION_EMOJI,
  type ReviewReactionSummary,
} from '@dockflow/lib/github-review-threads';

/** All eight reactions in canonical order, counts clamped, junk dropped. */
export function normalizeReviewCommentReactions(summary: ReviewReactionSummary | null | undefined) {
  return REVIEW_COMMENT_REACTIONS.map((content) => ({
    content,
    emoji: REVIEW_REACTION_EMOJI[content],
    count: Math.max(0, Math.trunc(summary?.[content] ?? 0) || 0),
  }));
}

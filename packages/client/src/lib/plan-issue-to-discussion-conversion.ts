import type { IssueToDiscussionPlan } from '@dockflow/lib/github-issue-relations';

/**
 * Fail-closed preflight for converting an issue to a discussion
 * (PLAN row 91). GitHub has no convert API, so conversion recreates
 * the discussion with attribution, cross-links, and closes the issue
 * as not planned; author/comments/reactions of the original thread
 * are not carried over. Refuses pull requests, locked issues,
 * repositories without Discussions, and category ids that do not
 * belong to the repository — before anything is created.
 */
export function planIssueToDiscussionConversion(input: {
  isPullRequest: boolean;
  locked: boolean;
  discussionsEnabled: boolean;
  categoryId: string;
  categoryIds: string[];
  commentCount: number;
}): IssueToDiscussionPlan {
  const errors: string[] = [];
  if (input.isPullRequest) errors.push('A pull request cannot be converted to a discussion.');
  if (input.locked) errors.push('A locked issue cannot be converted; unlock it first.');
  if (!input.discussionsEnabled) errors.push('Discussions are not enabled for this repository.');
  else if (!input.categoryIds.includes(input.categoryId))
    errors.push('The discussion category does not belong to this repository.');
  return {
    nativeConvertSupportedViaApi: false,
    ok: errors.length === 0,
    errors,
    reason:
      'GitHub exposes no convert-issue-to-discussion API; conversion recreates the discussion with attribution, cross-links both threads, and closes the issue as not planned.',
    preserved: ['title', 'body with original-author attribution', 'link to the original issue'],
    notPreserved: [
      'original author as discussion author',
      input.commentCount > 0
        ? `${input.commentCount} comment${input.commentCount === 1 ? '' : 's'} (linked, not copied)`
        : 'comments',
      'reactions, labels, assignees and timeline',
    ],
  };
}

import type { ReviewState, ReviewStateInput } from '@dockflow/lib/github-pr-readiness';

/** Required-review state from the review list + branch protection. */
export function reviewState(input: ReviewStateInput): ReviewState {
  const latestByAuthor: Record<string, string> = {};
  for (const review of input.reviews) {
    if (!review.author) continue;
    if (review.state === 'COMMENTED' || review.state === 'PENDING') continue;
    if (review.state === 'DISMISSED') {
      delete latestByAuthor[review.author];
      continue;
    }
    latestByAuthor[review.author] = review.state;
  }
  const approvals = Object.entries(latestByAuthor)
    .filter(([, state]) => state === 'APPROVED')
    .map(([author]) => author);
  const changesRequested = Object.entries(latestByAuthor)
    .filter(([, state]) => state === 'CHANGES_REQUESTED')
    .map(([author]) => author);
  const approvedLower = new Set(approvals.map((login) => login.toLowerCase()));
  const codeOwnersAwaitingApproval = input.codeOwners
    .filter((owner) => owner.startsWith('@') && !owner.includes('/'))
    .map((owner) => owner.slice(1))
    .filter((login) => !approvedLower.has(login.toLowerCase()));
  return {
    approvals,
    changesRequested,
    latestByAuthor,
    requiredApprovals: input.requiredApprovals,
    approvalsMet:
      input.requiredApprovals === null ? null : approvals.length >= input.requiredApprovals,
    requireCodeOwnerReviews: input.requireCodeOwnerReviews,
    codeOwnersAwaitingApproval,
    requestedReviewers: input.requestedReviewers,
    requestedTeams: input.requestedTeams,
  };
}

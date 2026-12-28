import { githubActivityProcedures } from './activity-procedures';
import { githubDiscussionProcedures } from './discussion-procedures';
import { githubGistProcedures } from './gist-procedures';
import { githubIssueProcedures } from './issue-procedures';
import { githubOrgProcedures } from './org-procedures';
import { githubPullProcedures } from './pull-procedures';
import { githubRepoProcedures } from './repo-procedures';
import { githubReviewProcedures } from './review-procedures';
import { githubSecurityProcedures } from './security-procedures';

/** Composed GitHub procedure groups (split from github.ts god file),
 * spread into the integrations router. */
export const githubProcedures = {
  ...githubRepoProcedures,
  ...githubIssueProcedures,
  ...githubPullProcedures,
  ...githubReviewProcedures,
  ...githubActivityProcedures,
  ...githubOrgProcedures,
  ...githubGistProcedures,
  ...githubDiscussionProcedures,
  ...githubSecurityProcedures,
};

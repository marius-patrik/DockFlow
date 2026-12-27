import { assigneeProcedures } from './assignee-procedures';
import { commentReactionProcedures } from './comment-reaction-procedures';
import { labelProcedures } from './label-procedures';
import { milestoneProcedures } from './milestone-procedures';
import { pullRequestProcedures } from './pull-request-procedures';
import { threadStateProcedures } from './thread-state-procedures';

export const githubThreadsProcedures = {
  ...labelProcedures,
  ...assigneeProcedures,
  ...milestoneProcedures,
  ...commentReactionProcedures,
  ...threadStateProcedures,
  ...pullRequestProcedures,
};

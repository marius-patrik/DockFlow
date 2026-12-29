import { gitBranchProcedures } from './git/branch-procedures';
import { gitHunkProcedures } from './git/hunk-procedures';
import { gitInspectionProcedures } from './git/inspection-procedures';
import { gitRebaseProcedures } from './git/rebase-procedures';
import { gitStagingProcedures } from './git/staging-procedures';
import { gitStashMergeProcedures } from './git/stash-merge-procedures';
import { gitSyncProcedures } from './git/sync-procedures';
import { t } from './procedure';

export { filterEnvFileDiffSections } from './git/filter-env-file-diff-sections';
export { gitForUser } from './git/git-for-user';
export { runGit } from './git/run-git';

export const gitRouter = t.router({
  ...gitInspectionProcedures,
  ...gitStagingProcedures,
  ...gitBranchProcedures,
  ...gitHunkProcedures,
  ...gitSyncProcedures,
  ...gitStashMergeProcedures,
  ...gitRebaseProcedures,
});

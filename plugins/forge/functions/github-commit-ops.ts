export type CommitOpKind = 'revert' | 'cherry-pick';

export interface CommitOpTarget {
  owner: string;
  repo: string;
  sha: string;
  subject: string;
  /** Branch the operation lands on (PR base). */
  baseBranch: string;
  parentCount: number;
}

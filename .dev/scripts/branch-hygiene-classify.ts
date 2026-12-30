export const PROTECTED_BRANCHES = new Set(['dev', 'main', 'master']);

export interface BranchInfo {
  name: string;
  sha: string;
  committerUnix: number;
  merged: boolean;
  /** Other branch names whose history contains this branch's tip. */
  containedBy: string[];
  diverged?: boolean;
}

export interface Classification {
  deletableMerged: string[];
  deletableAncestor: string[];
  /** Unmerged branch tips with no descendant: awaiting the land queue. */
  tips: string[];
  kept: string[];
}

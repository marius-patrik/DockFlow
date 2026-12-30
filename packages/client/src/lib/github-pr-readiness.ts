export interface CodeownersRule {
  pattern: string;
  owners: string[];
}

export interface FileOwners {
  path: string;
  owners: string[];
  pattern: string | null;
}

export type MergeState =
  'clean' | 'dirty' | 'blocked' | 'behind' | 'unstable' | 'has_hooks' | 'unknown' | 'draft';

export interface MergeGuidance {
  state: MergeState;
  label: string;
  guidance: string;
  canMerge: boolean;
  canUpdateBranch: boolean;
}

export interface ReviewStateInput {
  reviews: Array<{ author: string | null; state: string }>;
  requestedReviewers: string[];
  requestedTeams: string[];
  requiredApprovals: number | null;
  requireCodeOwnerReviews: boolean | null;
  codeOwners: string[];
}

export interface ReviewState {
  approvals: string[];
  changesRequested: string[];
  /** Latest decisive review per author, COMMENTED/DISMISSED excluded. */
  latestByAuthor: Record<string, string>;
  requiredApprovals: number | null;
  approvalsMet: boolean | null;
  requireCodeOwnerReviews: boolean | null;
  /** Code owners (users, not teams/emails) with no approval yet. */
  codeOwnersAwaitingApproval: string[];
  requestedReviewers: string[];
  requestedTeams: string[];
}

export interface ClosingReference {
  owner: string;
  repo: string;
  number: number;
  keyword: string;
}

export const CLOSING_KEYWORDS = [
  'close',
  'closes',
  'closed',
  'fix',
  'fixes',
  'fixed',
  'resolve',
  'resolves',
  'resolved',
];

export interface CheckAnnotationSummary {
  failure: number;
  warning: number;
  notice: number;
  total: number;
}

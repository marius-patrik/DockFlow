export interface IssueReference {
  owner: string;
  repo: string;
  number: number;
}

export interface SubIssueProgress {
  total: number;
  closed: number;
  /** 0-100, rounded; 0 when there are no sub-issues. */
  percent: number;
}

export interface LinkedPullRequest {
  owner: string;
  repo: string;
  number: number;
  title: string;
  state: string;
  merged: boolean;
  url: string;
}

/** A saved comment reply, stored locally per browser (no GitHub API). */
export interface SavedReply {
  id: string;
  name: string;
  body: string;
}

export const SAVED_REPLIES_LIMIT = 50;

export const SAVED_REPLY_BODY_LIMIT = 10_000;

export interface IssueToDiscussionPlan {
  /** Always false: GitHub exposes no convert-issue mutation. */
  nativeConvertSupportedViaApi: false;
  ok: boolean;
  errors: string[];
  reason: string;
  /** What the recreate flow carries over, and what it cannot. */
  preserved: string[];
  notPreserved: string[];
}

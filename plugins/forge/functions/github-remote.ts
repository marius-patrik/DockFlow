export interface GithubRepoRef {
  owner: string;
  name: string;
}

export interface PullRequestPrefill {
  title: string;
  body: string;
}

export interface ChecksSummary {
  passing: number;
  failing: number;
  pending: number;
  failingNames: string[];
}
export { parseGithubRemote } from '../../../packages/lib/src/github-remote';
export { pullRequestPrefill } from '../../../packages/lib/src/github-remote';
export { issueBranchName } from '../../../packages/lib/src/github-remote';

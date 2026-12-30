import type { GitHubRoute } from './github-route';

export interface GitHubRouteHistory {
  entries: GitHubRoute[];
  index: number;
}

export const GITHUB_HISTORY_CAP = 50;

/** Scoped-mirror base key for the last route; the mirror appends the
 *  server+account scope, so one account on two servers keeps two
 *  last routes. On the serving origin the mirror key is the legacy
 *  `dockflow-github-last-route:<userId>` key, so nothing migrates. */
export const PERSISTED_ROUTE_STORAGE_KEY = 'dockflow-github-last-route';

export const REPO_TABS = new Set<string>([
  'overview',
  'files',
  'branches',
  'commits',
  'tags',
  'issues',
  'pulls',
  'discussions',
  'wiki',
  'actions',
  'releases',
  'security',
  'projects',
  'insights',
  'packages',
  'settings',
]);

export interface GitHubThreadContextInput {
  kind: 'issue' | 'pull';
  repo: string;
  number: number;
  title: string;
  body: string;
  state: string;
  url: string;
  author: string | null;
  labels: string[];
  comments: Array<{ author: string | null; body: string }>;
  /** Pull requests only. */
  headRef?: string;
  baseRef?: string;
  changedFiles?: number;
  additions?: number;
  deletions?: number;
}

export interface GitHubRepoContextInput {
  fullName: string;
  description: string | null;
  language: string | null;
  stars: number;
  openIssues: number;
  defaultBranch: string;
  url: string;
  readme: string | null;
}

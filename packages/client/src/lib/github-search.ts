export const GITHUB_SEARCH_TYPES = [
  'code',
  'repositories',
  'issues',
  'pulls',
  'users',
  'orgs',
  'commits',
  'discussions',
] as const;

export type GitHubSearchType = (typeof GITHUB_SEARCH_TYPES)[number];

export const GITHUB_SEARCH_TYPE_LABELS: Record<GitHubSearchType, string> = {
  code: 'Code',
  repositories: 'Repositories',
  issues: 'Issues',
  pulls: 'Pull requests',
  users: 'Users',
  orgs: 'Organisations',
  commits: 'Commits',
  discussions: 'Discussions',
};

export interface SearchQualifierHelp {
  qualifier: string;
  description: string;
  types: GitHubSearchType[] | 'all';
}

export const SEARCH_QUALIFIERS: SearchQualifierHelp[] = [
  { qualifier: 'repo:owner/name', description: 'Limit to one repository', types: 'all' },
  { qualifier: 'org:name', description: 'Limit to an organisation', types: 'all' },
  { qualifier: 'user:name', description: 'Limit to a user', types: 'all' },
  {
    qualifier: 'language:TypeScript',
    description: 'Language filter',
    types: ['code', 'repositories'],
  },
  { qualifier: 'path:packages/client/src/', description: 'Path contains', types: ['code'] },
  { qualifier: 'filename:package.json', description: 'Exact file name', types: ['code'] },
  { qualifier: 'extension:ts', description: 'File extension', types: ['code'] },
  { qualifier: 'stars:>100', description: 'Star count range', types: ['repositories'] },
  { qualifier: 'forks:>=10', description: 'Fork count range', types: ['repositories'] },
  { qualifier: 'topic:react', description: 'Repository topic', types: ['repositories'] },
  {
    qualifier: 'is:open / is:closed / is:merged / is:draft',
    description: 'State',
    types: ['issues', 'pulls'],
  },
  { qualifier: 'label:bug', description: 'Has label', types: ['issues', 'pulls'] },
  {
    qualifier: 'author:name',
    description: 'Opened by',
    types: ['issues', 'pulls', 'commits', 'discussions'],
  },
  { qualifier: 'assignee:name', description: 'Assigned to', types: ['issues', 'pulls'] },
  { qualifier: 'review-requested:name', description: 'Review requested from', types: ['pulls'] },
  { qualifier: 'mentions:name', description: 'Mentions user', types: ['issues', 'pulls'] },
  { qualifier: 'created:>2026-01-01', description: 'Created after date', types: 'all' },
  { qualifier: 'updated:<2026-01-01', description: 'Updated before date', types: 'all' },
  { qualifier: 'sort:updated-desc', description: 'Sort (also via sort picker)', types: 'all' },
  { qualifier: '"exact phrase"', description: 'Exact phrase match', types: 'all' },
  { qualifier: '-qualifier:value', description: 'Negate any qualifier', types: 'all' },
];

export interface SavedGitHubSearch {
  name: string;
  type: GitHubSearchType;
  query: string;
}

export const MAX_SAVED_SEARCHES = 50;

export interface NotificationLike {
  id: string;
  unread: boolean;
  reason: string;
  updatedAt: string;
  subjectTitle: string;
  subjectType: string;
  repoFullName: string;
}

export type NotificationGroupBy = 'repo' | 'date' | 'none';

export const DATE_BUCKET_ORDER = ['Today', 'Yesterday', 'This week', 'This month', 'Older'];

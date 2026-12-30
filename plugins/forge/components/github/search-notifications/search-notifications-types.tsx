import type { useTranslation } from 'react-i18next';
import type { GitHubSearchType } from '../../../functions/github-search';

export const SAVED_SEARCHES_KEY = 'dockflow:github-saved-searches';

export const SAVED_NOTIFICATIONS_KEY = 'dockflow:github-saved-notifications';

export type SearchSort = 'best-match' | 'updated' | 'created' | 'stars' | 'forks' | 'comments';

export type Translate = ReturnType<typeof useTranslation>['t'];

export const SEARCH_TYPE_KEYS: Record<GitHubSearchType, string> = {
  code: 'repository.globalSearch.typeCode',
  repositories: 'repository.globalSearch.typeRepositories',
  issues: 'repository.globalSearch.typeIssues',
  pulls: 'repository.globalSearch.typePulls',
  users: 'repository.globalSearch.typeUsers',
  orgs: 'repository.globalSearch.typeOrgs',
  commits: 'repository.globalSearch.typeCommits',
  discussions: 'repository.globalSearch.typeDiscussions',
};

export const QUALIFIER_KEYS: Record<string, string> = {
  'repo:owner/name': 'repository.globalSearch.qualifierRepo',
  'org:name': 'repository.globalSearch.qualifierOrg',
  'user:name': 'repository.globalSearch.qualifierUser',
  'language:TypeScript': 'repository.globalSearch.qualifierLanguage',
  'path:packages/client/src/': 'repository.globalSearch.qualifierPath',
  'filename:package.json': 'repository.globalSearch.qualifierFilename',
  'extension:ts': 'repository.globalSearch.qualifierExtension',
  'stars:>100': 'repository.globalSearch.qualifierStars',
  'forks:>=10': 'repository.globalSearch.qualifierForks',
  'topic:react': 'repository.globalSearch.qualifierTopic',
  'is:open / is:closed / is:merged / is:draft': 'repository.globalSearch.qualifierState',
  'label:bug': 'repository.globalSearch.qualifierLabel',
  'author:name': 'repository.globalSearch.qualifierAuthor',
  'assignee:name': 'repository.globalSearch.qualifierAssignee',
  'review-requested:name': 'repository.globalSearch.qualifierReviewRequested',
  'mentions:name': 'repository.globalSearch.qualifierMentions',
  'created:>2026-01-01': 'repository.globalSearch.qualifierCreated',
  'updated:<2026-01-01': 'repository.globalSearch.qualifierUpdated',
  'sort:updated-desc': 'repository.globalSearch.qualifierSort',
  '"exact phrase"': 'repository.globalSearch.qualifierExactPhrase',
  '-qualifier:value': 'repository.globalSearch.qualifierNegate',
};

export const BUCKET_KEYS: Record<string, string> = {
  Today: 'repository.inbox.bucketToday',
  Yesterday: 'repository.inbox.bucketYesterday',
  'This week': 'repository.inbox.bucketThisWeek',
  'This month': 'repository.inbox.bucketThisMonth',
  Older: 'repository.inbox.bucketOlder',
};

export const REASON_KEYS: Record<string, string> = {
  assign: 'repository.inbox.reasonAssign',
  author: 'repository.inbox.reasonAuthor',
  comment: 'repository.inbox.reasonComment',
  ci_activity: 'repository.inbox.reasonCiActivity',
  invitation: 'repository.inbox.reasonInvitation',
  manual: 'repository.inbox.reasonManual',
  mention: 'repository.inbox.reasonMention',
  review_requested: 'repository.inbox.reasonReviewRequested',
  security_alert: 'repository.inbox.reasonSecurityAlert',
  state_change: 'repository.inbox.reasonStateChange',
  subscribed: 'repository.inbox.reasonSubscribed',
  team_mention: 'repository.inbox.reasonTeamMention',
  approval_requested: 'repository.inbox.reasonApprovalRequested',
};

export type SearchItem = {
  kind: string;
  id: string;
  title: string;
  subtitle: string;
  repoFullName?: string;
  path?: string;
  number?: number | undefined;
  login?: string;
  avatarUrl?: string;
  language?: string | null;
  stars?: number;
  fragments?: string[];
  labels?: Array<{ name: string; color: string }> | undefined;
  author?: { login: string; avatarUrl: string } | null | undefined;
  updatedAt?: string;
};

export type NotificationFilter = 'unread' | 'all' | 'participating' | 'saved';

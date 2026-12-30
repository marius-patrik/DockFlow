import type { GitHubRepoTab } from '../../../functions/github-route';

export const TABS: Array<[GitHubRepoTab, string]> = [
  ['overview', 'repository.tab.overview'],
  ['files', 'repository.tab.files'],
  ['branches', 'repository.tab.branches'],
  ['commits', 'repository.tab.commits'],
  ['tags', 'repository.tab.tags'],
  ['issues', 'repository.tab.issues'],
  ['pulls', 'repository.tab.pulls'],
  ['discussions', 'repository.tab.discussions'],
  ['wiki', 'repository.tab.wiki'],
  ['actions', 'repository.tab.actions'],
  ['releases', 'repository.tab.releases'],
  ['security', 'repository.tab.security'],
  ['projects', 'repository.tab.projects'],
  ['insights', 'repository.tab.insights'],
  ['packages', 'repository.tab.packages'],
  ['settings', 'repository.tab.settings'],
];

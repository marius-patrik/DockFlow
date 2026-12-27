import { gitHubRouteUrl, parseGitHubUrl } from '../src/lib/github-route';

let passed = 0;
let failed = 0;
function check(name: string, condition: boolean) {
  if (condition) passed += 1;
  else {
    failed += 1;
    console.error(`FAIL ${name}`);
  }
}

check(
  'repo url',
  JSON.stringify(parseGitHubUrl('https://github.com/marius-patrik/dockflow')) ===
    JSON.stringify({ kind: 'repo', repo: 'marius-patrik/dockflow', tab: 'overview' }),
);
check(
  'issue url',
  JSON.stringify(parseGitHubUrl('https://github.com/a/b/issues/42')) ===
    JSON.stringify({ kind: 'issue', repo: 'a/b', number: 42 }),
);
check(
  'pull url',
  JSON.stringify(parseGitHubUrl('https://github.com/a/b/pull/7')) ===
    JSON.stringify({ kind: 'pull', repo: 'a/b', number: 7 }),
);
check(
  'file url',
  JSON.stringify(parseGitHubUrl('https://github.com/a/b/blob/main/src/index.ts')) ===
    JSON.stringify({ kind: 'file', repo: 'a/b', ref: 'main', path: 'src/index.ts' }),
);
check(
  'actions url',
  JSON.stringify(parseGitHubUrl('https://github.com/a/b/actions')) ===
    JSON.stringify({ kind: 'repo', repo: 'a/b', tab: 'actions' }),
);
check(
  'notifications url',
  parseGitHubUrl('https://github.com/notifications')?.kind === 'notifications',
);
check(
  'api issue url (notification subject)',
  JSON.stringify(parseGitHubUrl('https://api.github.com/repos/a/b/issues/3')) ===
    JSON.stringify({ kind: 'issue', repo: 'a/b', number: 3 }),
);
check(
  'api pull url (notification subject)',
  JSON.stringify(parseGitHubUrl('https://api.github.com/repos/a/b/pulls/3')) ===
    JSON.stringify({ kind: 'pull', repo: 'a/b', number: 3 }),
);
check('external url not parsed', parseGitHubUrl('https://example.com/a/b') === null);
check('garbage not parsed', parseGitHubUrl('not a url') === null);
check(
  'route url round-trip',
  gitHubRouteUrl({ kind: 'issue', repo: 'a/b', number: 42 }) === 'https://github.com/a/b/issues/42',
);
check(
  'pagination contract: repos procedure paginates',
  await Bun.file(new URL('../src/server/github.ts', import.meta.url))
    .text()
    .then((source) =>
      source.includes('octokit.paginate(octokit.rest.repos.listForAuthenticatedUser'),
    ),
);
check(
  'no external window.open in GitHub surfaces',
  await Promise.all(
    ['../src/components/GitHubBrowser.tsx', '../src/panels/GitHubPanel.tsx'].map((path) =>
      Bun.file(new URL(path, import.meta.url)).text(),
    ),
  ).then((sources) => sources.every((source) => !source.includes('window.open'))),
);

check(
  'discussions url',
  JSON.stringify(parseGitHubUrl('https://github.com/a/b/discussions/9')) ===
    JSON.stringify({ kind: 'discussion', repo: 'a/b', number: 9 }),
);
check(
  'security url',
  parseGitHubUrl('https://github.com/a/b/security/dependabot')?.kind === 'repo',
);
check(
  'gist url',
  JSON.stringify(parseGitHubUrl('https://gist.github.com/user/abc123')) ===
    JSON.stringify({ kind: 'gist', id: 'abc123' }),
);
check(
  'org url',
  JSON.stringify(parseGitHubUrl('https://github.com/orgs/acme/teams')) ===
    JSON.stringify({ kind: 'org', org: 'acme' }),
);
check(
  'slice2 procedures present',
  await Bun.file(new URL('../src/server/github.ts', import.meta.url))
    .text()
    .then((src) =>
      [
        'githubSubmitReview',
        'githubCreatePendingReview',
        'githubGists',
        'githubOrgs',
        'githubCreateTeam',
        'githubDiscussions',
        'githubMarkDiscussionAnswer',
        'githubSecurityAlerts',
        'githubDismissSecurityAlert',
      ].every((n) => src.includes(n)),
    ),
);

check(
  'slice3 procedures present',
  await Bun.file(new URL('../src/server/github-actions.ts', import.meta.url))
    .text()
    .then((src) =>
      [
        'githubWorkflows',
        'githubWorkflowDispatchInputs',
        'githubSetWorkflowState',
        'githubDispatchWorkflow',
        'githubRerunWorkflowRun',
        'githubCancelWorkflowRun',
        'githubDeleteWorkflowRun',
        'githubJobLogs',
        'githubJobAnnotations',
        'githubRunArtifacts',
        'githubDownloadArtifact',
        'githubActionsCaches',
        'githubRunners',
        'githubCreateRelease',
        'githubUpdateRelease',
        'githubDeleteRelease',
        'githubGenerateReleaseNotes',
        'githubDownloadReleaseAsset',
      ].every((n) => src.includes(n)),
    ),
);
check(
  'slice3 procedures wired into integrations router',
  await Bun.file(new URL('../src/server/trpc.ts', import.meta.url))
    .text()
    .then((src) => src.includes('...githubActionsProcedures')),
);

check(
  'profile url',
  JSON.stringify(parseGitHubUrl('https://github.com/marius-patrik')) ===
    JSON.stringify({ kind: 'profile', login: 'marius-patrik' }),
);
check('reserved path is not a profile', parseGitHubUrl('https://github.com/explore') === null);
check(
  'slice4 procedures present and wired',
  await Promise.all(
    ['../src/server/github-social.ts', '../src/server/trpc.ts'].map((path) =>
      Bun.file(new URL(path, import.meta.url)).text(),
    ),
  ).then(
    ([src, trpc]) =>
      [
        'githubProfile',
        'githubFollowers',
        'githubSetFollowing',
        'githubStarred',
        'githubWatching',
        'githubRepoSocial',
        'githubSetStarred',
        'githubSetWatching',
        'githubForkRepo',
        'githubCreateRepo',
        'githubUpdateTopics',
        'githubRateLimit',
      ].every((n) => src.includes(n)) && trpc.includes('...githubSocialProcedures'),
  ),
);

check(
  'slice5 procedures present and wired',
  await Promise.all(
    ['../src/server/github-refs.ts', '../src/server/trpc.ts'].map((path) =>
      Bun.file(new URL(path, import.meta.url)).text(),
    ),
  ).then(
    ([src, trpc]) =>
      [
        'githubCreateBranch',
        'githubDeleteBranch',
        'githubRenameBranch',
        'githubBranchProtection',
        'githubUpdateBranchProtection',
        'githubCompare',
        'githubCommit',
        'githubCommitComments',
        'githubCreateCommitComment',
        'githubReactCommitComment',
        'githubTags',
        'githubCreateTag',
        'githubDeleteTag',
      ].every((n) => src.includes(n)) && trpc.includes('...githubRefsProcedures'),
  ),
);

check(
  'slice6 procedures present and wired',
  await Promise.all(
    ['../src/server/github-threads.ts', '../src/server/trpc.ts'].map((path) =>
      Bun.file(new URL(path, import.meta.url)).text(),
    ),
  ).then(
    ([src, trpc]) =>
      [
        'githubLabels',
        'githubCreateLabel',
        'githubSetThreadLabels',
        'githubSetAssignees',
        'githubMilestones',
        'githubSetThreadMilestone',
        'githubUpdateComment',
        'githubDeleteComment',
        'githubReactions',
        'githubSetReaction',
        'githubSetThreadLocked',
        'githubSetIssuePinned',
        'githubIssueDependencies',
        'githubThreadTimeline',
        'githubUpdatePullRequest',
        'githubSetPullDraft',
        'githubSetPullHeadBranch',
      ].every((n) => src.includes(n)) && trpc.includes('...githubThreadsProcedures'),
  ),
);

console.log(`github-smoke: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);

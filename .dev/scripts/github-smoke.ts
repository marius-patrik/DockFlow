import { generateKeyPairSync } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { gitHubRouteUrl } from '../../packages/client/src/lib/git-hub-route-url';
import { parseGitHubUrl } from '../../packages/client/src/lib/parse-git-hub-url';
import { openSealedGitHubSecret } from '../../packages/server/src/open-sealed-git-hub-secret';
import { sealGitHubSecret } from '../../packages/server/src/seal-git-hub-secret';

/** Read a module plus its god-file split parts (foo.tsx + foo/part-*). */
async function readSourceText(rel: string): Promise<string> {
  const file = path.join(import.meta.dir, rel);
  let text = readFileSync(file, 'utf8');
  const stemDir = file.replace(/\.[^.]+$/, '');
  if (existsSync(stemDir)) {
    const parts = readdirSync(stemDir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.(ts|tsx)$/.test(entry.name))
      .map((entry) => path.join(entry.parentPath, entry.name))
      .sort();
    for (const part of parts) text += `\n${readFileSync(part, 'utf8')}`;
  }
  return text;
}

/** Read several sources, preserving tuple arity for destructuring. */
async function readSources<const T extends readonly string[]>(
  paths: T,
): Promise<{ [K in keyof T]: string }> {
  return Promise.all(paths.map((rel) => readSourceText(rel))) as Promise<{
    [K in keyof T]: string;
  }>;
}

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
  JSON.stringify(parseGitHubUrl('https://github.com/example-org/example-repo')) ===
    JSON.stringify({ kind: 'repo', repo: 'example-org/example-repo', tab: 'overview' }),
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
  JSON.stringify(
    parseGitHubUrl('https://github.com/a/b/blob/main/packages/client/src/index.ts'),
  ) ===
    JSON.stringify({
      kind: 'file',
      repo: 'a/b',
      ref: 'main',
      path: 'packages/client/src/index.ts',
    }),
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
  await readSourceText('../../packages/server/src/github/repo-procedures.ts').then((source) =>
    source.includes('octokit.paginate(octokit.rest.repos.listForAuthenticatedUser'),
  ),
);
check(
  'no external window.open in GitHub surfaces',
  await readSources([
    '../../packages/client/src/components/GitHubBrowser.tsx',
    '../../packages/client/src/panels/GitHubPanel.tsx',
  ]).then((sources) => sources.every((source) => !source.includes('window.open'))),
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
  await readSources([
    '../../packages/server/src/github/review-procedures.ts',
    '../../packages/server/src/github/gist-procedures.ts',
    '../../packages/server/src/github/org-procedures.ts',
    '../../packages/server/src/github/discussion-procedures.ts',
    '../../packages/server/src/github/security-procedures.ts',
  ])
    .then((parts) => parts.join('\n'))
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
  await readSourceText('../../packages/server/src/github-actions.ts').then((src) =>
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
  await readSourceText('../../packages/server/src/trpc.ts').then((src) =>
    src.includes('...githubActionsProcedures'),
  ),
);

check(
  'profile url',
  JSON.stringify(parseGitHubUrl('https://github.com/example-user')) ===
    JSON.stringify({ kind: 'profile', login: 'example-user' }),
);
check(
  'explore path routes in-app',
  parseGitHubUrl('https://github.com/explore')?.kind === 'explore',
);
check('reserved path is not a profile', parseGitHubUrl('https://github.com/pricing') === null);
check(
  'slice4 procedures present and wired',
  await readSources([
    '../../packages/server/src/github-social.ts',
    '../../packages/server/src/trpc.ts',
  ]).then(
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
      ].every((n) => src!.includes(n)) && trpc!.includes('...githubSocialProcedures'),
  ),
);

check(
  'slice5 procedures present and wired',
  await readSources([
    '../../packages/server/src/github-refs.ts',
    '../../packages/server/src/trpc.ts',
  ]).then(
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
      ].every((n) => src!.includes(n)) && trpc!.includes('...githubRefsProcedures'),
  ),
);

check(
  'slice6 procedures present and wired',
  await readSources([
    '../../packages/server/src/github-threads/label-procedures.ts',
    '../../packages/server/src/github-threads/assignee-procedures.ts',
    '../../packages/server/src/github-threads/milestone-procedures.ts',
    '../../packages/server/src/github-threads/comment-reaction-procedures.ts',
    '../../packages/server/src/github-threads/thread-state-procedures.ts',
    '../../packages/server/src/github-threads/pull-request-procedures.ts',
    '../../packages/server/src/trpc.ts',
  ]).then(([labels, assignees, milestones, comments, state, pulls, trpc]) => {
    const src = [labels, assignees, milestones, comments, state, pulls].join('\n');
    return (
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
      ].every((n) => src.includes(n)) && trpc!.includes('...githubThreadsProcedures')
    );
  }),
);

check(
  'settings url',
  JSON.stringify(parseGitHubUrl('https://github.com/a/b/settings/actions')) ===
    JSON.stringify({ kind: 'repo', repo: 'a/b', tab: 'settings' }),
);
check(
  'slice7 procedures present and wired',
  await readSources([
    '../../packages/server/src/github-admin.ts',
    '../../packages/server/src/github-admin-actions.ts',
    '../../packages/server/src/trpc.ts',
  ]).then(
    ([admin, actions, trpc]) =>
      [
        'githubRepoSettings',
        'githubUpdateRepoSettings',
        'githubCollaborators',
        'githubAddCollaborator',
        'githubRulesets',
        'githubCreateRuleset',
        'githubWebhooks',
        'githubWebhookDeliveries',
        'githubDeployKeys',
        'githubPages',
        'githubInteractionLimits',
        'githubTransferRepo',
        'githubDeleteRepo',
      ].every((n) => admin!.includes(n)) &&
      [
        'githubActionsPermissions',
        'githubActionsSecrets',
        'githubSetActionsSecret',
        'githubActionsVariables',
        'githubEnvironments',
        'githubUpsertEnvironment',
        'githubReviewPendingDeployments',
      ].every((n) => actions!.includes(n)) &&
      trpc!.includes('...githubAdminProcedures') &&
      trpc!.includes('...githubAdminActionsProcedures'),
  ),
);
{
  const pair = generateKeyPairSync('x25519');
  const publicRaw = Buffer.from(
    (pair.publicKey.export({ format: 'jwk' }) as { x: string }).x,
    'base64url',
  );
  const secretRaw = Buffer.from(
    (pair.privateKey.export({ format: 'jwk' }) as { d: string }).d,
    'base64url',
  );
  const sealed = await sealGitHubSecret(publicRaw.toString('base64'), 'smoke-secret-value');
  check(
    'sealed box overhead is 48 bytes',
    Buffer.from(sealed, 'base64').length === 'smoke-secret-value'.length + 48,
  );
  check(
    'sealed box round-trips',
    (await openSealedGitHubSecret(new Uint8Array(secretRaw), new Uint8Array(publicRaw), sealed)) ===
      'smoke-secret-value',
  );
}

check(
  'slice 8 code procedures wired (repo home/blame/search/write/upload/rename/archive)',
  await readSources([
    '../../packages/server/src/github-code.ts',
    '../../packages/server/src/trpc.ts',
    '../../packages/client/src/components/github/code.tsx',
  ]).then(
    ([code, trpc, ui]) =>
      [
        'githubRepoHome',
        'githubFileBlame',
        'githubCodeSearch',
        'githubWriteFile',
        'githubUploadFile',
        'githubDeleteFile',
        'githubRenameFile',
        'githubRepoArchive',
      ].every((name) => code!.includes(name)) &&
      trpc!.includes('...githubCodeProcedures') &&
      ui!.includes('GitHubCodeEditor'),
  ),
);

check(
  'slice 9 search/notifications procedures wired',
  await readSources([
    '../../packages/server/src/github-search-notifications.ts',
    '../../packages/server/src/trpc.ts',
    '../../packages/client/src/components/github/search-notifications.tsx',
    '../../packages/client/src/components/PinnedApps.tsx',
  ]).then(
    ([server, trpc, ui, pinned]) =>
      [
        'githubGlobalSearch',
        'githubUnreadNotificationCount',
        'githubMarkNotificationDone',
        'githubDeleteNotificationSubscription',
        'githubSetRepoSubscription',
      ].every((name) => server!.includes(name)) &&
      trpc!.includes('...githubSearchNotificationsProcedures') &&
      ui!.includes('GlobalSearch') &&
      ui!.includes('RepoWatchSettings') &&
      pinned!.includes('githubUnreadCount'),
  ),
);
check(
  'search url routes in-app',
  JSON.stringify(parseGitHubUrl('https://github.com/search?q=label%3Abug&type=issues')) ===
    JSON.stringify({ kind: 'search', query: 'label:bug', type: 'issues' }),
);

check(
  'slice 10 account procedures wired',
  await readSources([
    '../../packages/server/src/github-account.ts',
    '../../packages/server/src/trpc.ts',
    '../../packages/client/src/components/github/account.tsx',
  ]).then(
    ([server, trpc, ui]) =>
      [
        'githubSshKeys',
        'githubAddSshKey',
        'githubGpgKeys',
        'githubEmails',
        'githubBlockedUsers',
        'githubSponsors',
        'githubSocialAccounts',
      ].every((name) => server!.includes(name)) &&
      trpc!.includes('...githubAccountProcedures') &&
      ui!.includes('AccountSettings'),
  ),
);
check(
  'account settings url routes in-app',
  parseGitHubUrl('https://github.com/settings/keys')?.kind === 'account',
);

check(
  'slice 11 projects procedures wired',
  await readSources([
    '../../packages/server/src/github-projects.ts',
    '../../packages/server/src/trpc.ts',
    '../../packages/client/src/components/github/projects.tsx',
    '../../packages/client/src/components/github/project-list.tsx',
  ]).then(
    ([server, trpc, ui, list]) =>
      [
        'githubProjects',
        'githubProject',
        'githubCreateProject',
        'githubUpdateProject',
        'githubDeleteProject',
        'githubCopyProject',
        'githubCreateProjectField',
        'githubUpdateProjectField',
        'githubDeleteProjectField',
        'githubAddProjectItem',
        'githubAddProjectDraft',
        'githubConvertProjectDraft',
        'githubSetProjectItemField',
        'githubArchiveProjectItem',
        'githubDeleteProjectItem',
        'githubLinkProjectRepository',
        'githubDeleteProjectWorkflow',
        'githubCreateProjectStatusUpdate',
      ].every((name) => server!.includes(name)) &&
      trpc!.includes('...githubProjectsProcedures') &&
      ui!.includes('ProjectDetail') &&
      list!.includes('ProjectList'),
  ),
);
check(
  'project urls route in-app',
  JSON.stringify(parseGitHubUrl('https://github.com/orgs/acme/projects/3')) ===
    JSON.stringify({ kind: 'project', owner: 'acme', number: 3 }) &&
    JSON.stringify(parseGitHubUrl('https://github.com/users/username/projects')) ===
      JSON.stringify({ kind: 'projects', scope: 'owner', owner: 'username' }) &&
    JSON.stringify(parseGitHubUrl('https://github.com/acme/app/projects')) ===
      JSON.stringify({ kind: 'repo', repo: 'acme/app', tab: 'projects' }),
);

check(
  'slice 12 security procedures wired',
  await readSources([
    '../../packages/server/src/github-security.ts',
    '../../packages/server/src/trpc.ts',
    '../../packages/client/src/components/github/security.tsx',
    '../../packages/client/src/components/github/security-sections.tsx',
    '../../packages/client/src/components/github/security-dependencies.tsx',
  ]).then(
    ([server, trpc, ui, sections, dependencies]) =>
      [
        'githubSecurityPolicy',
        'githubSaveSecurityPolicy',
        'githubSetPrivateVulnerabilityReporting',
        'githubAdvisories',
        'githubCreateAdvisory',
        'githubUpdateAdvisory',
        'githubRequestAdvisoryCve',
        'githubDependencyGraph',
        'githubDependencyReview',
        'githubDependabotConfig',
        'githubSaveDependabotConfig',
        'githubCodeqlSetup',
        'githubUpdateCodeqlSetup',
        'githubBypassRequests',
        'githubReviewBypassRequest',
      ].every((name) => server!.includes(name)) &&
      trpc!.includes('...githubSecurityProcedures') &&
      ui!.includes('SecurityTab') &&
      sections!.includes('AdvisoriesSection') &&
      dependencies!.includes('BypassRequestsSection'),
  ),
);

check(
  'slice 13 insights + packages procedures wired',
  await readSources([
    '../../packages/server/src/github-insights.ts',
    '../../packages/server/src/trpc.ts',
    '../../packages/client/src/components/github/insights.tsx',
    '../../packages/client/src/components/github/packages.tsx',
    '../../packages/client/src/components/github/repo-detail.tsx',
  ]).then(
    ([server, trpc, insights, packages, detail]) =>
      [
        'githubInsights',
        'githubPackages',
        'githubPackage',
        'githubPackageVersions',
        'githubDeletePackage',
        'githubDeletePackageVersion',
        'githubRestorePackage',
        'githubRestorePackageVersion',
      ].every((name) => server!.includes(name)) &&
      trpc!.includes('...githubInsightsProcedures') &&
      insights!.includes('InsightsTab') &&
      packages!.includes('PackagesTab') &&
      detail!.includes("'insights'") &&
      detail!.includes("'packages'"),
  ),
);
check(
  'insights/packages urls route in-app',
  JSON.stringify(parseGitHubUrl('https://github.com/acme/app/insights')) ===
    JSON.stringify({ kind: 'repo', repo: 'acme/app', tab: 'insights' }) &&
    JSON.stringify(parseGitHubUrl('https://github.com/acme/app/pulse')) ===
      JSON.stringify({ kind: 'repo', repo: 'acme/app', tab: 'insights' }) &&
    JSON.stringify(parseGitHubUrl('https://github.com/acme/app/network')) ===
      JSON.stringify({ kind: 'repo', repo: 'acme/app', tab: 'insights' }) &&
    JSON.stringify(parseGitHubUrl('https://github.com/acme/app/packages')) ===
      JSON.stringify({ kind: 'repo', repo: 'acme/app', tab: 'packages' }),
);

check(
  'slice 14 thread filters + templates wired',
  await readSources([
    '../../packages/server/src/github-thread-discovery.ts',
    '../../packages/server/src/trpc.ts',
    '../../packages/client/src/components/github/thread-discovery.tsx',
    '../../packages/client/src/components/github/repo-detail.tsx',
    '../../packages/client/src/lib/github-thread-discovery.ts',
  ]).then(
    ([server, trpc, ui, detail, lib]) =>
      ['githubThreadSearch', 'githubTemplates'].every((name) => server!.includes(name)) &&
      trpc!.includes('...githubThreadDiscoveryProcedures') &&
      ui!.includes('ThreadFilterBar') &&
      ui!.includes('TemplateFormFields') &&
      detail!.includes('githubThreadSearch') &&
      detail!.includes('githubTemplates') &&
      lib!.includes('buildThreadSearchQuery') &&
      lib!.includes('parseIssueForm'),
  ),
);

check(
  'slice 15 PR merge readiness wired',
  await readSources([
    '../../packages/server/src/github-pr-readiness.ts',
    '../../packages/server/src/trpc.ts',
    '../../packages/client/src/components/github/pr-readiness.tsx',
    '../../packages/client/src/components/github/thread-detail.tsx',
    '../../packages/client/src/lib/github-pr-readiness.ts',
  ]).then(
    ([server, trpc, ui, detail, lib]) =>
      [
        'githubPullRequestReadiness',
        'githubUpdatePullRequestBranch',
        'githubSetPullRequestAutoMerge',
        'githubSetPullRequestMergeQueue',
        'githubCheckDetail',
        'githubRerunCheck',
      ].every((name) => server!.includes(name)) &&
      trpc!.includes('...githubPrReadinessProcedures') &&
      ui!.includes('MergeReadiness') &&
      ui!.includes('CheckRow') &&
      detail!.includes('MergeReadiness') &&
      detail!.includes('CheckRow') &&
      lib!.includes('parseCodeowners') &&
      lib!.includes('mergeGuidance'),
  ),
);

check(
  'slice 16 issue relationships wired',
  await readSources([
    '../../packages/server/src/github-issue-relations.ts',
    '../../packages/server/src/trpc.ts',
    '../../packages/client/src/components/github/issue-relations.tsx',
    '../../packages/client/src/components/github/thread-detail.tsx',
    '../../packages/client/src/components/github/shared.tsx',
    '../../packages/client/src/lib/github-issue-relations.ts',
  ]).then(
    ([server, trpc, ui, detail, shared, lib]) =>
      [
        'githubIssueRelations',
        'githubAddSubIssue',
        'githubRemoveSubIssue',
        'githubCreateSubIssue',
        'githubSetIssueType',
        'githubTransferIssue',
        'githubCreateLinkedBranch',
        'githubConvertIssueToDiscussion',
      ].every((name) => server!.includes(name)) &&
      trpc!.includes('...githubIssueRelationsProcedures') &&
      ui!.includes('IssueRelations') &&
      detail!.includes('IssueRelations') &&
      shared!.includes('Saved replies') &&
      lib!.includes('parseIssueReference') &&
      lib!.includes('normaliseLinkedPullRequests'),
  ),
);

check(
  'slice 17 shell integration wired',
  await readSources([
    '../../packages/client/src/lib/github-shell.ts',
    '../../packages/client/src/components/GitHubBrowser.tsx',
    '../../packages/client/src/components/GitHubBrowser/use-github-browser.tsx',
    '../../packages/client/src/components/ContextProducers.tsx',
    '../../packages/client/src/components/github/repo-detail.tsx',
    '../../packages/client/src/panels/GitHubPanel.tsx',
  ]).then(
    ([lib, browser, hook, producers, detail, panel]) =>
      lib!.includes('pushRouteHistory') &&
      lib!.includes('extractGitHubRouteFromText') &&
      lib!.includes('parsePersistedRoute') &&
      hook!.includes('github.back') &&
      hook!.includes('github.new-issue') &&
      browser!.includes('interceptPaste') &&
      hook!.includes('repos.clone') &&
      hook!.includes('PERSISTED_ROUTE_STORAGE_KEY') &&
      producers!.includes('renderGitHubThreadContext') &&
      producers!.includes('githubPullRequest.query') &&
      detail!.includes('dockflow:github-create') &&
      panel!.includes('extractGitHubRouteFromText'),
  ),
);

check(
  'slice 18 repo-home completion wired',
  await readSources([
    '../../packages/client/src/lib/github-repo-home.ts',
    '../../packages/server/src/github-code.ts',
    '../../packages/client/src/components/github/code.tsx',
    '../../packages/client/src/components/github/repo-home.tsx',
    '../../packages/client/src/lib/github-route.ts',
  ]).then(
    ([lib, server, code, home, route]) =>
      lib!.includes('parseGeoJson') &&
      lib!.includes('parseStl') &&
      lib!.includes('extractSymbols') &&
      lib!.includes('findHighlightLine') &&
      server!.includes('githubUpdateRepoAbout') &&
      server!.includes('githubFilePreviewBytes') &&
      server!.includes('getAllEnvironments') &&
      code!.includes('GeoJsonPreviewView') &&
      code!.includes('StlPreviewView') &&
      code!.includes('revealLine={targetLine}') &&
      home!.includes('AboutEditorDialog') &&
      home!.includes('repository.homePage.environments') &&
      route!.includes('highlight?: string'),
  ),
);

check(
  'slice 19 actions completion wired',
  await readSources([
    '../../packages/client/src/lib/github-actions.ts',
    '../../packages/server/src/github-actions-extra.ts',
    '../../packages/server/src/trpc.ts',
    '../../packages/client/src/components/github/workflow-file.tsx',
    '../../packages/client/src/components/github/actions.tsx',
    '../../packages/client/src/components/github/releases.tsx',
  ]).then(
    ([lib, server, trpc, ui, actions, releases]) =>
      lib!.includes('STARTER_WORKFLOWS') &&
      lib!.includes('aggregateActionsUsage') &&
      lib!.includes('validateWorkflowYaml') &&
      server!.includes('githubWorkflowFile') &&
      server!.includes('githubSaveWorkflowFile') &&
      server!.includes('githubStarterWorkflows') &&
      server!.includes('githubActionsUsage') &&
      trpc!.includes('...githubActionsExtraProcedures') &&
      ui!.includes('WorkflowFileDialog') &&
      ui!.includes('StarterWorkflows') &&
      ui!.includes('ActionsUsage') &&
      actions!.includes('repository.actions.viewEdit') &&
      releases!.includes('ReleaseCompare') &&
      releases!.includes('defaultCompareTag'),
  ),
);

check(
  'slice 20 PR diff completion wired',
  await readSources([
    '../../packages/client/src/lib/github-diff.ts',
    '../../packages/server/src/github-pr-files.ts',
    '../../packages/server/src/trpc.ts',
    '../../packages/client/src/components/github/pr-files.tsx',
    '../../packages/client/src/components/github/thread-detail.tsx',
    '../../packages/client/src/components/github/thread-meta.tsx',
  ]).then(
    ([lib, server, trpc, ui, detail, meta]) =>
      lib!.includes('splitRows') &&
      lib!.includes('filterWhitespaceOnly') &&
      lib!.includes('buildDiffTree') &&
      server!.includes('githubPrViewedFiles') &&
      server!.includes('markFileAsViewed') &&
      server!.includes('githubSuggestedActors') &&
      server!.includes('addAssigneesToAssignable') &&
      server!.includes('githubPrProjects') &&
      trpc!.includes('...githubPrFilesProcedures') &&
      ui!.includes('repository.prFiles.ignoreWhitespace') &&
      ui!.includes('repository.prFiles.markViewed') &&
      detail!.includes('<PrFiles') &&
      meta!.includes('repository.thread.assignCopilot') &&
      meta!.includes('repository.thread.addToProject'),
  ),
);

check(
  'slice 21 org settings wired',
  await readSources([
    '../../packages/client/src/lib/github-org-settings.ts',
    '../../packages/server/src/github-org-settings.ts',
    '../../packages/server/src/trpc.ts',
    '../../packages/client/src/components/github/org-settings.tsx',
    '../../packages/client/src/components/github/orgs.tsx',
  ]).then(
    ([lib, server, trpc, ui, orgs]) =>
      lib!.includes('ORG_PRIVILEGE_FIELDS') &&
      lib!.includes('summariseSamlState') &&
      server!.includes('githubOrgSettings') &&
      server!.includes('githubOrgAuditLog') &&
      server!.includes('samlIdentityProvider') &&
      trpc!.includes('...githubOrgSettingsProcedures') &&
      ui!.includes('repository.orgsPage.privilegesTitle') &&
      ui!.includes('repository.orgsPage.auditTitle') &&
      ui!.includes('repository.orgsPage.samlTitle') &&
      orgs!.includes('<OrgSettings'),
  ),
);

check(
  'slice 22 wiki wired',
  await readSources([
    '../../packages/client/src/lib/github-wiki.ts',
    '../../packages/server/src/github-wiki.ts',
    '../../packages/server/src/github-wiki/wiki-read-procedures.ts',
    '../../packages/server/src/github-wiki/wiki-write-procedures.ts',
    '../../packages/server/src/github-wiki/run-wiki-git.ts',
    '../../packages/server/src/trpc.ts',
    '../../packages/client/src/components/github/wiki.tsx',
    '../../packages/client/src/components/github/repo-detail.tsx',
    '../../packages/client/src/lib/github-route.ts',
  ]).then(
    ([lib, server, wikiRead, wikiWrite, wikiGit, trpc, ui, detail, route]) =>
      lib!.includes('rewriteWikiLinks') &&
      lib!.includes('parseWikiHistory') &&
      (wikiRead! + wikiWrite!).includes('githubWikiSavePage') &&
      server!.includes('.wiki.git') &&
      wikiGit!.includes('GIT_ASKPASS') &&
      trpc!.includes('...githubWikiProcedures') &&
      ui!.includes('repository.wiki.newPage') &&
      ui!.includes('repository.history') &&
      detail!.includes('<WikiTab') &&
      route!.includes("wiki: 'wiki'"),
  ),
);

check(
  'slice 23 discovery wired',
  await readSources([
    '../../packages/client/src/lib/github-discovery.ts',
    '../../packages/server/src/github-discovery.ts',
    '../../packages/server/src/trpc.ts',
    '../../packages/client/src/components/github/explore.tsx',
    '../../packages/client/src/components/GitHubBrowser.tsx',
    '../../packages/client/src/lib/github-route.ts',
  ]).then(
    ([lib, server, trpc, ui, browser, route]) =>
      lib!.includes('trendingQuery') &&
      lib!.includes('parseImportSource') &&
      server!.includes('githubImportRepository') &&
      server!.includes("'clone', '--mirror'") &&
      server!.includes('githubExplore') &&
      server!.includes('githubPinnedItems') &&
      trpc!.includes('...githubDiscoveryProcedures') &&
      ui!.includes('repository.discovery.beginImport') &&
      ui!.includes('repository.discovery.marketplace') &&
      browser!.includes('<ExploreView') &&
      route!.includes("kind: 'explore'"),
  ),
);

check(
  'slice 24 commit ops wired',
  await readSources([
    '../../packages/client/src/lib/github-commit-ops.ts',
    '../../packages/server/src/github-commit-ops.ts',
    '../../packages/server/src/trpc.ts',
    '../../packages/client/src/components/github/refs.tsx',
    '../../packages/client/src/components/github/repo-detail.tsx',
  ]).then(
    ([lib, server, trpc, ui, detail]) =>
      lib!.includes('cherryPickGuidance') &&
      lib!.includes('branchNameForCommitOp') &&
      server!.includes('githubRevertCommit') &&
      server!.includes('githubCherryPickCommit') &&
      server!.includes("'cherry-pick', '-x'") &&
      server!.includes('GIT_ASKPASS') &&
      trpc!.includes('...githubCommitOpsProcedures') &&
      ui!.includes('repository.refs.revertCreatesPr') &&
      ui!.includes('repository.refs.cherryPickCreatesPr') &&
      detail!.includes('defaultBranch={info.defaultBranch}'),
  ),
);

check(
  'slice 25 enterprise hostname wired',
  await readSources([
    '../../packages/client/src/lib/github-enterprise.ts',
    '../../packages/server/src/github-auth.ts',
    '../../packages/server/src/github/github-client.ts',
    '../../packages/client/src/components/GitHubConnectDialog.tsx',
    '../../packages/client/src/db/github-auth-schema.ts',
  ]).then(
    ([lib, auth, server, ui, schema]) =>
      lib!.includes('normalizeGithubHostname') &&
      lib!.includes('/api/v3') &&
      auth!.includes("'--hostname'") &&
      auth!.includes('getStoredGitHubConnection') &&
      server!.includes('githubApiBaseUrl(hostname)') &&
      ui!.includes('repository.connectDialog.hostnameHint') &&
      schema!.includes("text('hostname')"),
  ),
);

check(
  'slice 26 codespaces + copilot wired',
  await readSources([
    '../../packages/client/src/lib/github-codespaces-copilot.ts',
    '../../packages/server/src/github-codespaces.ts',
    '../../packages/server/src/trpc.ts',
    '../../packages/client/src/components/github/codespaces-copilot.tsx',
    '../../packages/client/src/components/github/account.tsx',
  ]).then(
    ([lib, server, trpc, ui, account]) =>
      lib!.includes('validateCreateCodespace') &&
      lib!.includes('summarizeCopilotSeats') &&
      server!.includes('githubCreateCodespace') &&
      server!.includes('sealGitHubSecret') &&
      server!.includes('githubCopilotSeatAction') &&
      trpc!.includes('...githubCodespacesProcedures') &&
      ui!.includes('repository.codespaces.newCodespace') &&
      ui!.includes('repository.copilot.assignSeats') &&
      account!.includes('<CodespacesSection />') &&
      account!.includes('<CopilotSection />'),
  ),
);

check(
  'slice 28 i18n deep surfaces wired',
  await readSources([
    '../../packages/client/src/components/github/explore.tsx',
    '../../packages/client/src/components/github/wiki.tsx',
    '../../packages/client/src/components/github/discussions.tsx',
    '../../packages/client/src/components/github/gists.tsx',
    '../../packages/client/src/i18n/en.ts',
    '../../packages/client/src/i18n/cs.ts',
    '../../packages/client/src/i18n/sk.ts',
  ]).then(
    ([explore, wiki, discussions, gists, en, cs, sk]) =>
      explore!.includes('repository.discovery.beginImport') &&
      wiki!.includes('repository.wiki.newPage') &&
      discussions!.includes('repository.discussion.newDiscussion') &&
      gists!.includes('repository.gist.newGist') &&
      en!.includes('discovery: {') &&
      cs!.includes('discovery: {') &&
      sk!.includes('discovery: {'),
  ),
);

check(
  'slice 29 i18n thread surfaces wired',
  await readSources([
    '../../packages/client/src/components/github/thread-detail.tsx',
    '../../packages/client/src/components/github/thread-meta.tsx',
    '../../packages/client/src/i18n/en.ts',
    '../../packages/client/src/i18n/cs.ts',
    '../../packages/client/src/i18n/sk.ts',
  ]).then(
    ([detail, meta, en, cs, sk]) =>
      detail!.includes('repository.thread.closeIssue') &&
      detail!.includes('repository.thread.submitPending') &&
      meta!.includes('repository.thread.labels') &&
      meta!.includes('repository.thread.timeline') &&
      en!.includes('thread: {') &&
      cs!.includes('thread: {') &&
      sk!.includes('thread: {'),
  ),
);

check(
  'slice 30 i18n actions surfaces wired',
  await readSources([
    '../../packages/client/src/components/github/actions.tsx',
    '../../packages/client/src/components/github/workflow-file.tsx',
    '../../packages/client/src/i18n/en.ts',
    '../../packages/client/src/i18n/cs.ts',
    '../../packages/client/src/i18n/sk.ts',
  ]).then(
    ([actions, workflowFile, en, cs, sk]) =>
      actions!.includes('repository.actions.runWorkflow') &&
      actions!.includes('actionsStatusLabel') &&
      workflowFile!.includes('repository.actions.createWorkflow') &&
      workflowFile!.includes('repository.actions.billableMinutes') &&
      en!.includes('actions: {') &&
      cs!.includes('actions: {') &&
      sk!.includes('actions: {'),
  ),
);

check(
  'slice 31 i18n security surfaces wired',
  await readSources([
    '../../packages/client/src/components/github/security.tsx',
    '../../packages/client/src/components/github/security-sections.tsx',
    '../../packages/client/src/components/github/security-dependencies.tsx',
    '../../packages/client/src/i18n/en.ts',
    '../../packages/client/src/i18n/cs.ts',
    '../../packages/client/src/i18n/sk.ts',
  ]).then(
    ([security, sections, dependencies, en, cs, sk]) =>
      security!.includes('repository.security.dismissAlert') &&
      security!.includes('securityStateLabel') &&
      sections!.includes('repository.security.privateReporting') &&
      sections!.includes('repository.security.newDraftAdvisory') &&
      dependencies!.includes('repository.security.dependencyGraph') &&
      dependencies!.includes('repository.security.approveBypass') &&
      en!.includes('security: {') &&
      cs!.includes('security: {') &&
      sk!.includes('security: {'),
  ),
);

check(
  'slice 32 i18n insights/packages/releases surfaces wired',
  await readSources([
    '../../packages/client/src/components/github/insights.tsx',
    '../../packages/client/src/components/github/packages.tsx',
    '../../packages/client/src/components/github/releases.tsx',
    '../../packages/client/src/i18n/en.ts',
    '../../packages/client/src/i18n/cs.ts',
    '../../packages/client/src/i18n/sk.ts',
  ]).then(
    ([insights, packages, releases, en, cs, sk]) =>
      insights!.includes('repository.insights.commitActivitySummary') &&
      insights!.includes('repository.insights.daySunday') &&
      packages!.includes('repository.packages.deleteConfirm') &&
      packages!.includes('repository.packages.noPackagesRepo') &&
      releases!.includes('repository.releases.compareSummary') &&
      releases!.includes('repository.releases.generateNotes') &&
      en!.includes('insights: {') &&
      cs!.includes('packages: {') &&
      sk!.includes('releases: {'),
  ),
);

check(
  'slice 33 i18n codespaces/copilot/connect surfaces wired',
  await readSources([
    '../../packages/client/src/components/github/codespaces-copilot.tsx',
    '../../packages/client/src/components/GitHubConnectDialog.tsx',
    '../../packages/client/src/i18n/en.ts',
    '../../packages/client/src/i18n/cs.ts',
    '../../packages/client/src/i18n/sk.ts',
  ]).then(
    ([codespaces, connect, en, cs, sk]) =>
      codespaces!.includes('repository.codespaces.newCodespace') &&
      codespaces!.includes('codespaceStateLabel(t,') &&
      codespaces!.includes('repository.copilot.assignSeats') &&
      connect!.includes('repository.connectDialog.stepCopy') &&
      connect!.includes('repository.connectDialog.disconnectNote') &&
      en!.includes('codespaces: {') &&
      cs!.includes('copilot: {') &&
      sk!.includes('connectDialog: {'),
  ),
);

check(
  'slice 34 i18n relations/readiness/prFiles surfaces wired',
  await readSources([
    '../../packages/client/src/components/github/issue-relations.tsx',
    '../../packages/client/src/components/github/pr-readiness.tsx',
    '../../packages/client/src/components/github/pr-files.tsx',
    '../../packages/client/src/i18n/en.ts',
    '../../packages/client/src/i18n/cs.ts',
    '../../packages/client/src/i18n/sk.ts',
  ]).then(
    ([relations, readiness, prFiles, en, cs, sk]) =>
      relations!.includes('repository.relations.convertNote') &&
      relations!.includes('repository.relations.progress') &&
      readiness!.includes('repository.readiness.requiredApprovalsMet') &&
      readiness!.includes('checkStateLabel(t,') &&
      prFiles!.includes('repository.prFiles.viewedProgress') &&
      prFiles!.includes('prFileStatusLabel(t,') &&
      en!.includes('relations: {') &&
      cs!.includes('readiness: {') &&
      sk!.includes('prFiles: {'),
  ),
);

check(
  'slice 35 i18n code/refs surfaces wired',
  await readSources([
    '../../packages/client/src/components/github/code.tsx',
    '../../packages/client/src/components/github/refs.tsx',
    '../../packages/client/src/i18n/en.ts',
    '../../packages/client/src/i18n/cs.ts',
    '../../packages/client/src/i18n/sk.ts',
  ]).then(
    ([code, refs, en, cs, sk]) =>
      code!.includes('repository.code.deleteDescriptionBranch') &&
      code!.includes('repository.code.symbolAria') &&
      refs!.includes('repository.refs.compareSummary') &&
      refs!.includes('compareStatusLabel(t,') &&
      refs!.includes('prFileStatusLabel(t,') &&
      en!.includes('code: {') &&
      cs!.includes('refs: {') &&
      sk!.includes('refs: {'),
  ),
);

check(
  'slice 36 i18n search/inbox/account surfaces wired',
  await readSources([
    '../../packages/client/src/components/github/search-notifications.tsx',
    '../../packages/client/src/components/github/account.tsx',
    '../../packages/client/src/i18n/en.ts',
    '../../packages/client/src/i18n/cs.ts',
    '../../packages/client/src/i18n/sk.ts',
  ]).then(
    ([searchNotifications, account, en, cs, sk]) =>
      searchNotifications!.includes('repository.globalSearch.savedName') &&
      searchNotifications!.includes('repository.inbox.savedCount') &&
      searchNotifications!.includes('reasonLabel(t,') &&
      account!.includes('repository.accountPage.sponsorsSummary') &&
      account!.includes('repository.accountPage.tokensNote') &&
      en!.includes('globalSearch: {') &&
      cs!.includes('inbox: {') &&
      sk!.includes('accountPage: {'),
  ),
);

check(
  'slice 37 i18n projects surfaces wired',
  await readSources([
    '../../packages/client/src/components/github/projects.tsx',
    '../../packages/client/src/components/github/project-list.tsx',
    '../../packages/client/src/components/github/project-items.tsx',
    '../../packages/client/src/i18n/en.ts',
    '../../packages/client/src/i18n/cs.ts',
    '../../packages/client/src/i18n/sk.ts',
  ]).then(
    ([projects, list, items, en, cs, sk]) =>
      projects!.includes('repository.projectsPage.progress') &&
      projects!.includes('projectColumnLabel(t,') &&
      projects!.includes('projectStatusLabel(t,') &&
      list!.includes('repository.projectsPage.createdToast') &&
      items!.includes('projectKindLabel(t,') &&
      en!.includes('projectsPage: {') &&
      cs!.includes('projectsPage: {') &&
      sk!.includes('projectsPage: {'),
  ),
);

check(
  'slice 38 i18n settings/admin surfaces wired',
  await readSources([
    '../../packages/client/src/components/github/settings.tsx',
    '../../packages/client/src/components/github/settings-actions.tsx',
    '../../packages/client/src/components/github/settings-more.tsx',
    '../../packages/client/src/i18n/en.ts',
    '../../packages/client/src/i18n/cs.ts',
    '../../packages/client/src/i18n/sk.ts',
  ]).then(
    ([settings, actions, more, en, cs, sk]) =>
      settings!.includes('repository.settingsPage.saveGeneral') &&
      settings!.includes('permissionLabel(t,') &&
      actions!.includes('repository.settingsPage.secretsDesc') &&
      actions!.includes('visibilityLabel(t,') &&
      more!.includes('repository.settingsPage.dangerTitle') &&
      more!.includes('repository.settingsPage.deleteDialogTitle') &&
      en!.includes('settingsPage: {') &&
      cs!.includes('settingsPage: {') &&
      sk!.includes('settingsPage: {'),
  ),
);

check(
  'slice 39 i18n orgs surfaces wired',
  await readSources([
    '../../packages/client/src/components/github/orgs.tsx',
    '../../packages/client/src/components/github/org-settings.tsx',
    '../../packages/client/src/i18n/en.ts',
    '../../packages/client/src/i18n/cs.ts',
    '../../packages/client/src/i18n/sk.ts',
  ]).then(
    ([orgs, settings, en, cs, sk]) =>
      orgs!.includes('repository.orgsPage.newTeam') &&
      orgs!.includes('repository.orgsPage.removeMemberDesc') &&
      settings!.includes('repository.orgsPage.privilegesTitle') &&
      settings!.includes('repository.orgsPage.samlSummaryConfigured') &&
      en!.includes('orgsPage: {') &&
      cs!.includes('orgsPage: {') &&
      sk!.includes('orgsPage: {'),
  ),
);

check(
  'slice 40 i18n remaining chrome surfaces wired',
  await readSources([
    '../../packages/client/src/components/github/repo-home.tsx',
    '../../packages/client/src/components/github/social.tsx',
    '../../packages/client/src/components/github/repo-detail.tsx',
    '../../packages/client/src/components/github/thread-discovery.tsx',
    '../../packages/client/src/i18n/en.ts',
    '../../packages/client/src/i18n/cs.ts',
    '../../packages/client/src/i18n/sk.ts',
  ]).then(
    ([home, social, detail, filter, en, cs, sk]) =>
      home!.includes('repository.homePage.latestCommit') &&
      social!.includes('repository.socialPage.createRepository') &&
      detail!.includes('repository.detailPage.createIssue') &&
      filter!.includes('repository.filterBar.draftOnly') &&
      en!.includes('homePage: {') &&
      cs!.includes('socialPage: {') &&
      sk!.includes('detailPage: {'),
  ),
);

check(
  'slice 41 enterprise deep-link routing wired',
  parseGitHubUrl('https://github.example.com/a/b/issues/42', 'github.example.com')?.kind ===
    'issue' &&
    parseGitHubUrl('https://github.example.com/a/b/issues/42') === null &&
    parseGitHubUrl('https://github.com/a/b/issues/42', 'github.example.com') === null &&
    gitHubRouteUrl({ kind: 'issue', repo: 'a/b', number: 42 }, 'github.example.com') ===
      'https://github.example.com/a/b/issues/42' &&
    (await readSources([
      '../../packages/client/src/components/GitHubBrowser.tsx',
      '../../packages/client/src/panels/GitHubPanel.tsx',
      '../../packages/client/src/components/github/code.tsx',
      '../../packages/client/src/components/github/repo-home.tsx',
    ]).then(
      ([browser, panel, code, home]) =>
        browser!.includes('githubAuth.data?.hostname') &&
        panel!.includes('githubAuth.data?.hostname') &&
        code!.includes('hostname') &&
        home!.includes('githubAuth.data?.hostname'),
    )),
);

check(
  'slice 42 discussion labels/reactions/poll wired',
  await readSources([
    '../../packages/server/src/github-discussions.ts',
    '../../packages/server/src/trpc.ts',
    '../../packages/client/src/components/github/discussions.tsx',
    '../../packages/server/src/github/discussion-procedures.ts',
  ]).then(
    ([server, trpc, ui, github]) =>
      server!.includes('addDiscussionPollVote') &&
      server!.includes('addLabelsToLabelable') &&
      trpc!.includes('githubDiscussionsProcedures') &&
      ui!.includes('githubDiscussionPollVote') &&
      ui!.includes('normalizeReactionGroups') &&
      github!.includes('reactionGroups'),
  ),
);

check(
  'slice 43 review threads resolve/suggestions/Copilot wired',
  await readSources([
    '../../packages/server/src/github-review-threads.ts',
    '../../packages/server/src/trpc.ts',
    '../../packages/server/src/github/review-procedures.ts',
    '../../packages/client/src/components/github/thread-detail.tsx',
    '../../packages/client/src/lib/github-review-threads.ts',
  ]).then(
    ([server, trpc, github, ui, lib]) =>
      server!.includes('unresolveReviewThread') &&
      server!.includes('githubApplySuggestion') &&
      server!.includes('COPILOT_REVIEWER_LOGIN') &&
      trpc!.includes('githubReviewThreadsProcedures') &&
      github!.includes('fetchReviewThreadState') &&
      ui!.includes('githubApplySuggestion') &&
      ui!.includes('githubRequestCopilotReview') &&
      lib!.includes('copilot-pull-request-reviewer[bot]'),
  ),
);

check(
  'slice 44 dependabot fix PR wired',
  await readSources([
    '../../packages/server/src/github-security.ts',
    '../../packages/client/src/components/github/security.tsx',
    '../../packages/client/src/lib/github-dependabot-fix.ts',
  ]).then(
    ([server, ui, lib]) =>
      server!.includes('githubDependabotCreateFixPr') &&
      server!.includes('bumpManifestDependency') &&
      ui!.includes('githubDependabotCreateFixPr') &&
      lib!.includes('dependabotFixBranchName'),
  ),
);

check(
  'slice 45 discussion comment actions wired',
  await readSources([
    '../../packages/server/src/github-discussions.ts',
    '../../packages/server/src/github/discussion-procedures.ts',
    '../../packages/client/src/components/github/discussions.tsx',
  ]).then(
    ([server, github, ui]) =>
      server!.includes('githubUpdateDiscussionComment') &&
      server!.includes('githubDeleteDiscussionComment') &&
      server!.includes('... on DiscussionComment') &&
      github!.includes('viewerCanUpdate') &&
      ui!.includes('commentActions') &&
      ui!.includes('githubDeleteDiscussionComment'),
  ),
);

check(
  'slice 46 review comment actions wired',
  await readSources([
    '../../packages/server/src/github-review-threads.ts',
    '../../packages/server/src/github/review-procedures.ts',
    '../../packages/client/src/components/github/thread-detail.tsx',
    '../../packages/client/src/lib/github-review-threads.ts',
  ]).then(
    ([server, github, ui, lib]) =>
      server!.includes('githubUpdateReviewComment') &&
      server!.includes('githubDeleteReviewComment') &&
      server!.includes('createForPullRequestReviewComment') &&
      server!.includes('deleteForPullRequestReviewComment') &&
      github!.includes('normalizeReviewCommentReactions') &&
      github!.includes('viewerLogin') &&
      ui!.includes('githubReviewCommentReaction') &&
      ui!.includes('isOwnReviewComment') &&
      lib!.includes('REVIEW_COMMENT_REACTIONS'),
  ),
);

check(
  'slice 47 comment minimize wired',
  await readSources([
    '../../packages/server/src/github-comment-minimize.ts',
    '../../packages/server/src/github-minimized-states.ts',
    '../../packages/server/src/github/review-procedures.ts',
    '../../packages/server/src/github/discussion-procedures.ts',
    '../../packages/client/src/components/github/comment-minimize.tsx',
    '../../packages/client/src/lib/github-comment-minimize.ts',
  ]).then(
    ([server, states, github, discussion, ui, lib]) =>
      server!.includes('githubMinimizeComment') &&
      server!.includes('githubUnminimizeComment') &&
      server!.includes('minimizeComment') &&
      states!.includes('on Minimizable') &&
      github!.includes('fetchCommentMinimizedStates') &&
      discussion!.includes('viewerCanMinimize') &&
      ui!.includes('githubMinimizeComment') &&
      lib!.includes('COMMENT_MINIMIZE_CLASSIFIERS'),
  ),
);

console.log(`github-smoke: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);

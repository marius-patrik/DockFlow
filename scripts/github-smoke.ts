import { generateKeyPairSync } from 'node:crypto';
import { gitHubRouteUrl, parseGitHubUrl } from '../src/lib/github-route';
import { openSealedGitHubSecret, sealGitHubSecret } from '../src/server/github-sealed-box';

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
  await Bun.file(new URL('../src/server/github/repo-procedures.ts', import.meta.url))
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
  await Promise.all(
    [
      '../src/server/github/review-procedures.ts',
      '../src/server/github/gist-procedures.ts',
      '../src/server/github/org-procedures.ts',
      '../src/server/github/discussion-procedures.ts',
      '../src/server/github/security-procedures.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  )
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
check(
  'explore path routes in-app',
  parseGitHubUrl('https://github.com/explore')?.kind === 'explore',
);
check('reserved path is not a profile', parseGitHubUrl('https://github.com/pricing') === null);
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
    [
      '../src/server/github-threads/label-procedures.ts',
      '../src/server/github-threads/assignee-procedures.ts',
      '../src/server/github-threads/milestone-procedures.ts',
      '../src/server/github-threads/comment-reaction-procedures.ts',
      '../src/server/github-threads/thread-state-procedures.ts',
      '../src/server/github-threads/pull-request-procedures.ts',
      '../src/server/trpc.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(([labels, assignees, milestones, comments, state, pulls, trpc]) => {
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
      ].every((n) => src.includes(n)) && trpc.includes('...githubThreadsProcedures')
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
  await Promise.all(
    [
      '../src/server/github-admin.ts',
      '../src/server/github-admin-actions.ts',
      '../src/server/trpc.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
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
      ].every((n) => admin.includes(n)) &&
      [
        'githubActionsPermissions',
        'githubActionsSecrets',
        'githubSetActionsSecret',
        'githubActionsVariables',
        'githubEnvironments',
        'githubUpsertEnvironment',
        'githubReviewPendingDeployments',
      ].every((n) => actions.includes(n)) &&
      trpc.includes('...githubAdminProcedures') &&
      trpc.includes('...githubAdminActionsProcedures'),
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
  await Promise.all(
    [
      '../src/server/github-code.ts',
      '../src/server/trpc.ts',
      '../src/components/github/code.tsx',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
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
      ].every((name) => code.includes(name)) &&
      trpc.includes('...githubCodeProcedures') &&
      ui.includes('GitHubCodeEditor'),
  ),
);

check(
  'slice 9 search/notifications procedures wired',
  await Promise.all(
    [
      '../src/server/github-search-notifications.ts',
      '../src/server/trpc.ts',
      '../src/components/github/search-notifications.tsx',
      '../src/components/PinnedApps.tsx',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([server, trpc, ui, pinned]) =>
      [
        'githubGlobalSearch',
        'githubUnreadNotificationCount',
        'githubMarkNotificationDone',
        'githubDeleteNotificationSubscription',
        'githubSetRepoSubscription',
      ].every((name) => server.includes(name)) &&
      trpc.includes('...githubSearchNotificationsProcedures') &&
      ui.includes('GlobalSearch') &&
      ui.includes('RepoWatchSettings') &&
      pinned.includes('githubUnreadCount'),
  ),
);
check(
  'search url routes in-app',
  JSON.stringify(parseGitHubUrl('https://github.com/search?q=label%3Abug&type=issues')) ===
    JSON.stringify({ kind: 'search', query: 'label:bug', type: 'issues' }),
);

check(
  'slice 10 account procedures wired',
  await Promise.all(
    [
      '../src/server/github-account.ts',
      '../src/server/trpc.ts',
      '../src/components/github/account.tsx',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([server, trpc, ui]) =>
      [
        'githubSshKeys',
        'githubAddSshKey',
        'githubGpgKeys',
        'githubEmails',
        'githubBlockedUsers',
        'githubSponsors',
        'githubSocialAccounts',
      ].every((name) => server.includes(name)) &&
      trpc.includes('...githubAccountProcedures') &&
      ui.includes('AccountSettings'),
  ),
);
check(
  'account settings url routes in-app',
  parseGitHubUrl('https://github.com/settings/keys')?.kind === 'account',
);

check(
  'slice 11 projects procedures wired',
  await Promise.all(
    [
      '../src/server/github-projects.ts',
      '../src/server/trpc.ts',
      '../src/components/github/projects.tsx',
      '../src/components/github/project-list.tsx',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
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
      ].every((name) => server.includes(name)) &&
      trpc.includes('...githubProjectsProcedures') &&
      ui.includes('ProjectDetail') &&
      list.includes('ProjectList'),
  ),
);
check(
  'project urls route in-app',
  JSON.stringify(parseGitHubUrl('https://github.com/orgs/acme/projects/3')) ===
    JSON.stringify({ kind: 'project', owner: 'acme', number: 3 }) &&
    JSON.stringify(parseGitHubUrl('https://github.com/users/patrik/projects')) ===
      JSON.stringify({ kind: 'projects', scope: 'owner', owner: 'patrik' }) &&
    JSON.stringify(parseGitHubUrl('https://github.com/acme/app/projects')) ===
      JSON.stringify({ kind: 'repo', repo: 'acme/app', tab: 'projects' }),
);

check(
  'slice 12 security procedures wired',
  await Promise.all(
    [
      '../src/server/github-security.ts',
      '../src/server/trpc.ts',
      '../src/components/github/security.tsx',
      '../src/components/github/security-sections.tsx',
      '../src/components/github/security-dependencies.tsx',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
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
      ].every((name) => server.includes(name)) &&
      trpc.includes('...githubSecurityProcedures') &&
      ui.includes('SecurityTab') &&
      sections.includes('AdvisoriesSection') &&
      dependencies.includes('BypassRequestsSection'),
  ),
);

check(
  'slice 13 insights + packages procedures wired',
  await Promise.all(
    [
      '../src/server/github-insights.ts',
      '../src/server/trpc.ts',
      '../src/components/github/insights.tsx',
      '../src/components/github/packages.tsx',
      '../src/components/github/repo-detail.tsx',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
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
      ].every((name) => server.includes(name)) &&
      trpc.includes('...githubInsightsProcedures') &&
      insights.includes('InsightsTab') &&
      packages.includes('PackagesTab') &&
      detail.includes("'insights'") &&
      detail.includes("'packages'"),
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
  await Promise.all(
    [
      '../src/server/github-thread-discovery.ts',
      '../src/server/trpc.ts',
      '../src/components/github/thread-discovery.tsx',
      '../src/components/github/repo-detail.tsx',
      '../src/lib/github-thread-discovery.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([server, trpc, ui, detail, lib]) =>
      ['githubThreadSearch', 'githubTemplates'].every((name) => server.includes(name)) &&
      trpc.includes('...githubThreadDiscoveryProcedures') &&
      ui.includes('ThreadFilterBar') &&
      ui.includes('TemplateFormFields') &&
      detail.includes('githubThreadSearch') &&
      detail.includes('githubTemplates') &&
      lib.includes('buildThreadSearchQuery') &&
      lib.includes('parseIssueForm'),
  ),
);

check(
  'slice 15 PR merge readiness wired',
  await Promise.all(
    [
      '../src/server/github-pr-readiness.ts',
      '../src/server/trpc.ts',
      '../src/components/github/pr-readiness.tsx',
      '../src/components/github/thread-detail.tsx',
      '../src/lib/github-pr-readiness.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([server, trpc, ui, detail, lib]) =>
      [
        'githubPullRequestReadiness',
        'githubUpdatePullRequestBranch',
        'githubSetPullRequestAutoMerge',
        'githubSetPullRequestMergeQueue',
        'githubCheckDetail',
        'githubRerunCheck',
      ].every((name) => server.includes(name)) &&
      trpc.includes('...githubPrReadinessProcedures') &&
      ui.includes('MergeReadiness') &&
      ui.includes('CheckRow') &&
      detail.includes('MergeReadiness') &&
      detail.includes('CheckRow') &&
      lib.includes('parseCodeowners') &&
      lib.includes('mergeGuidance'),
  ),
);

check(
  'slice 16 issue relationships wired',
  await Promise.all(
    [
      '../src/server/github-issue-relations.ts',
      '../src/server/trpc.ts',
      '../src/components/github/issue-relations.tsx',
      '../src/components/github/thread-detail.tsx',
      '../src/components/github/shared.tsx',
      '../src/lib/github-issue-relations.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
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
      ].every((name) => server.includes(name)) &&
      trpc.includes('...githubIssueRelationsProcedures') &&
      ui.includes('IssueRelations') &&
      detail.includes('IssueRelations') &&
      shared.includes('Saved replies') &&
      lib.includes('parseIssueReference') &&
      lib.includes('normaliseLinkedPullRequests'),
  ),
);

check(
  'slice 17 shell integration wired',
  await Promise.all(
    [
      '../src/lib/github-shell.ts',
      '../src/components/GitHubBrowser.tsx',
      '../src/components/ContextProducers.tsx',
      '../src/components/github/repo-detail.tsx',
      '../src/panels/GitHubPanel.tsx',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([lib, browser, producers, detail, panel]) =>
      lib.includes('pushRouteHistory') &&
      lib.includes('extractGitHubRouteFromText') &&
      lib.includes('parsePersistedRoute') &&
      browser.includes('github.back') &&
      browser.includes('github.new-issue') &&
      browser.includes('interceptPaste') &&
      browser.includes('repos.clone') &&
      browser.includes('persistedRouteKey') &&
      producers.includes('renderGitHubThreadContext') &&
      producers.includes('githubPullRequest.query') &&
      detail.includes('dockflow:github-create') &&
      panel.includes('extractGitHubRouteFromText'),
  ),
);

check(
  'slice 18 repo-home completion wired',
  await Promise.all(
    [
      '../src/lib/github-repo-home.ts',
      '../src/server/github-code.ts',
      '../src/components/github/code.tsx',
      '../src/components/github/repo-home.tsx',
      '../src/lib/github-route.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([lib, server, code, home, route]) =>
      lib.includes('parseGeoJson') &&
      lib.includes('parseStl') &&
      lib.includes('extractSymbols') &&
      lib.includes('findHighlightLine') &&
      server.includes('githubUpdateRepoAbout') &&
      server.includes('githubFilePreviewBytes') &&
      server.includes('getAllEnvironments') &&
      code.includes('GeoJsonPreviewView') &&
      code.includes('StlPreviewView') &&
      code.includes('revealLine={targetLine}') &&
      home.includes('AboutEditorDialog') &&
      home.includes('repository.homePage.environments') &&
      route.includes('highlight?: string'),
  ),
);

check(
  'slice 19 actions completion wired',
  await Promise.all(
    [
      '../src/lib/github-actions.ts',
      '../src/server/github-actions-extra.ts',
      '../src/server/trpc.ts',
      '../src/components/github/workflow-file.tsx',
      '../src/components/github/actions.tsx',
      '../src/components/github/releases.tsx',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([lib, server, trpc, ui, actions, releases]) =>
      lib.includes('STARTER_WORKFLOWS') &&
      lib.includes('aggregateActionsUsage') &&
      lib.includes('validateWorkflowYaml') &&
      server.includes('githubWorkflowFile') &&
      server.includes('githubSaveWorkflowFile') &&
      server.includes('githubStarterWorkflows') &&
      server.includes('githubActionsUsage') &&
      trpc.includes('...githubActionsExtraProcedures') &&
      ui.includes('WorkflowFileDialog') &&
      ui.includes('StarterWorkflows') &&
      ui.includes('ActionsUsage') &&
      actions.includes('repository.actions.viewEdit') &&
      releases.includes('ReleaseCompare') &&
      releases.includes('defaultCompareTag'),
  ),
);

check(
  'slice 20 PR diff completion wired',
  await Promise.all(
    [
      '../src/lib/github-diff.ts',
      '../src/server/github-pr-files.ts',
      '../src/server/trpc.ts',
      '../src/components/github/pr-files.tsx',
      '../src/components/github/thread-detail.tsx',
      '../src/components/github/thread-meta.tsx',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([lib, server, trpc, ui, detail, meta]) =>
      lib.includes('splitRows') &&
      lib.includes('filterWhitespaceOnly') &&
      lib.includes('buildDiffTree') &&
      server.includes('githubPrViewedFiles') &&
      server.includes('markFileAsViewed') &&
      server.includes('githubSuggestedActors') &&
      server.includes('addAssigneesToAssignable') &&
      server.includes('githubPrProjects') &&
      trpc.includes('...githubPrFilesProcedures') &&
      ui.includes('repository.prFiles.ignoreWhitespace') &&
      ui.includes('repository.prFiles.markViewed') &&
      detail.includes('<PrFiles') &&
      meta.includes('repository.thread.assignCopilot') &&
      meta.includes('repository.thread.addToProject'),
  ),
);

check(
  'slice 21 org settings wired',
  await Promise.all(
    [
      '../src/lib/github-org-settings.ts',
      '../src/server/github-org-settings.ts',
      '../src/server/trpc.ts',
      '../src/components/github/org-settings.tsx',
      '../src/components/github/orgs.tsx',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([lib, server, trpc, ui, orgs]) =>
      lib.includes('ORG_PRIVILEGE_FIELDS') &&
      lib.includes('summariseSamlState') &&
      server.includes('githubOrgSettings') &&
      server.includes('githubOrgAuditLog') &&
      server.includes('samlIdentityProvider') &&
      trpc.includes('...githubOrgSettingsProcedures') &&
      ui.includes('repository.orgsPage.privilegesTitle') &&
      ui.includes('repository.orgsPage.auditTitle') &&
      ui.includes('repository.orgsPage.samlTitle') &&
      orgs.includes('<OrgSettings'),
  ),
);

check(
  'slice 22 wiki wired',
  await Promise.all(
    [
      '../src/lib/github-wiki.ts',
      '../src/server/github-wiki.ts',
      '../src/server/github-wiki/wiki-read-procedures.ts',
      '../src/server/github-wiki/wiki-write-procedures.ts',
      '../src/server/github-wiki/run-wiki-git.ts',
      '../src/server/trpc.ts',
      '../src/components/github/wiki.tsx',
      '../src/components/github/repo-detail.tsx',
      '../src/lib/github-route.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([lib, server, wikiRead, wikiWrite, wikiGit, trpc, ui, detail, route]) =>
      lib.includes('rewriteWikiLinks') &&
      lib.includes('parseWikiHistory') &&
      (wikiRead + wikiWrite).includes('githubWikiSavePage') &&
      server.includes('.wiki.git') &&
      wikiGit.includes('GIT_ASKPASS') &&
      trpc.includes('...githubWikiProcedures') &&
      ui.includes('repository.wiki.newPage') &&
      ui.includes('repository.history') &&
      detail.includes('<WikiTab') &&
      route.includes("wiki: 'wiki'"),
  ),
);

check(
  'slice 23 discovery wired',
  await Promise.all(
    [
      '../src/lib/github-discovery.ts',
      '../src/server/github-discovery.ts',
      '../src/server/trpc.ts',
      '../src/components/github/explore.tsx',
      '../src/components/GitHubBrowser.tsx',
      '../src/lib/github-route.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([lib, server, trpc, ui, browser, route]) =>
      lib.includes('trendingQuery') &&
      lib.includes('parseImportSource') &&
      server.includes('githubImportRepository') &&
      server.includes("'clone', '--mirror'") &&
      server.includes('githubExplore') &&
      server.includes('githubPinnedItems') &&
      trpc.includes('...githubDiscoveryProcedures') &&
      ui.includes('repository.discovery.beginImport') &&
      ui.includes('repository.discovery.marketplace') &&
      browser.includes('<ExploreView') &&
      route.includes("kind: 'explore'"),
  ),
);

check(
  'slice 24 commit ops wired',
  await Promise.all(
    [
      '../src/lib/github-commit-ops.ts',
      '../src/server/github-commit-ops.ts',
      '../src/server/trpc.ts',
      '../src/components/github/refs.tsx',
      '../src/components/github/repo-detail.tsx',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([lib, server, trpc, ui, detail]) =>
      lib.includes('cherryPickGuidance') &&
      lib.includes('branchNameForCommitOp') &&
      server.includes('githubRevertCommit') &&
      server.includes('githubCherryPickCommit') &&
      server.includes("'cherry-pick', '-x'") &&
      server.includes('GIT_ASKPASS') &&
      trpc.includes('...githubCommitOpsProcedures') &&
      ui.includes('repository.refs.revertCreatesPr') &&
      ui.includes('repository.refs.cherryPickCreatesPr') &&
      detail.includes('defaultBranch={info.defaultBranch}'),
  ),
);

check(
  'slice 25 enterprise hostname wired',
  await Promise.all(
    [
      '../src/lib/github-enterprise.ts',
      '../src/server/github-auth.ts',
      '../src/server/github/github-client.ts',
      '../src/components/GitHubConnectDialog.tsx',
      '../src/db/github-auth-schema.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([lib, auth, server, ui, schema]) =>
      lib.includes('normalizeGithubHostname') &&
      lib.includes('/api/v3') &&
      auth.includes("'--hostname'") &&
      auth.includes('getStoredGitHubConnection') &&
      server.includes('githubApiBaseUrl(hostname)') &&
      ui.includes('repository.connectDialog.hostnameHint') &&
      schema.includes("text('hostname')"),
  ),
);

check(
  'slice 26 codespaces + copilot wired',
  await Promise.all(
    [
      '../src/lib/github-codespaces-copilot.ts',
      '../src/server/github-codespaces.ts',
      '../src/server/trpc.ts',
      '../src/components/github/codespaces-copilot.tsx',
      '../src/components/github/account.tsx',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([lib, server, trpc, ui, account]) =>
      lib.includes('validateCreateCodespace') &&
      lib.includes('summarizeCopilotSeats') &&
      server.includes('githubCreateCodespace') &&
      server.includes('sealGitHubSecret') &&
      server.includes('githubCopilotSeatAction') &&
      trpc.includes('...githubCodespacesProcedures') &&
      ui.includes('repository.codespaces.newCodespace') &&
      ui.includes('repository.copilot.assignSeats') &&
      account.includes('<CodespacesSection />') &&
      account.includes('<CopilotSection />'),
  ),
);

check(
  'slice 28 i18n deep surfaces wired',
  await Promise.all(
    [
      '../src/components/github/explore.tsx',
      '../src/components/github/wiki.tsx',
      '../src/components/github/discussions.tsx',
      '../src/components/github/gists.tsx',
      '../src/i18n/en.ts',
      '../src/i18n/cs.ts',
      '../src/i18n/sk.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([explore, wiki, discussions, gists, en, cs, sk]) =>
      explore.includes('repository.discovery.beginImport') &&
      wiki.includes('repository.wiki.newPage') &&
      discussions.includes('repository.discussion.newDiscussion') &&
      gists.includes('repository.gist.newGist') &&
      en.includes('discovery: {') &&
      cs.includes('discovery: {') &&
      sk.includes('discovery: {'),
  ),
);

check(
  'slice 29 i18n thread surfaces wired',
  await Promise.all(
    [
      '../src/components/github/thread-detail.tsx',
      '../src/components/github/thread-meta.tsx',
      '../src/i18n/en.ts',
      '../src/i18n/cs.ts',
      '../src/i18n/sk.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([detail, meta, en, cs, sk]) =>
      detail.includes('repository.thread.closeIssue') &&
      detail.includes('repository.thread.submitPending') &&
      meta.includes('repository.thread.labels') &&
      meta.includes('repository.thread.timeline') &&
      en.includes('thread: {') &&
      cs.includes('thread: {') &&
      sk.includes('thread: {'),
  ),
);

check(
  'slice 30 i18n actions surfaces wired',
  await Promise.all(
    [
      '../src/components/github/actions.tsx',
      '../src/components/github/workflow-file.tsx',
      '../src/i18n/en.ts',
      '../src/i18n/cs.ts',
      '../src/i18n/sk.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([actions, workflowFile, en, cs, sk]) =>
      actions.includes('repository.actions.runWorkflow') &&
      actions.includes('actionsStatusLabel') &&
      workflowFile.includes('repository.actions.createWorkflow') &&
      workflowFile.includes('repository.actions.billableMinutes') &&
      en.includes('actions: {') &&
      cs.includes('actions: {') &&
      sk.includes('actions: {'),
  ),
);

check(
  'slice 31 i18n security surfaces wired',
  await Promise.all(
    [
      '../src/components/github/security.tsx',
      '../src/components/github/security-sections.tsx',
      '../src/components/github/security-dependencies.tsx',
      '../src/i18n/en.ts',
      '../src/i18n/cs.ts',
      '../src/i18n/sk.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([security, sections, dependencies, en, cs, sk]) =>
      security.includes('repository.security.dismissAlert') &&
      security.includes('securityStateLabel') &&
      sections.includes('repository.security.privateReporting') &&
      sections.includes('repository.security.newDraftAdvisory') &&
      dependencies.includes('repository.security.dependencyGraph') &&
      dependencies.includes('repository.security.approveBypass') &&
      en.includes('security: {') &&
      cs.includes('security: {') &&
      sk.includes('security: {'),
  ),
);

check(
  'slice 32 i18n insights/packages/releases surfaces wired',
  await Promise.all(
    [
      '../src/components/github/insights.tsx',
      '../src/components/github/packages.tsx',
      '../src/components/github/releases.tsx',
      '../src/i18n/en.ts',
      '../src/i18n/cs.ts',
      '../src/i18n/sk.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([insights, packages, releases, en, cs, sk]) =>
      insights.includes('repository.insights.commitActivitySummary') &&
      insights.includes('repository.insights.daySunday') &&
      packages.includes('repository.packages.deleteConfirm') &&
      packages.includes('repository.packages.noPackagesRepo') &&
      releases.includes('repository.releases.compareSummary') &&
      releases.includes('repository.releases.generateNotes') &&
      en.includes('insights: {') &&
      cs.includes('packages: {') &&
      sk.includes('releases: {'),
  ),
);

check(
  'slice 33 i18n codespaces/copilot/connect surfaces wired',
  await Promise.all(
    [
      '../src/components/github/codespaces-copilot.tsx',
      '../src/components/GitHubConnectDialog.tsx',
      '../src/i18n/en.ts',
      '../src/i18n/cs.ts',
      '../src/i18n/sk.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([codespaces, connect, en, cs, sk]) =>
      codespaces.includes('repository.codespaces.newCodespace') &&
      codespaces.includes('codespaceStateLabel(t,') &&
      codespaces.includes('repository.copilot.assignSeats') &&
      connect.includes('repository.connectDialog.stepCopy') &&
      connect.includes('repository.connectDialog.disconnectNote') &&
      en.includes('codespaces: {') &&
      cs.includes('copilot: {') &&
      sk.includes('connectDialog: {'),
  ),
);

check(
  'slice 34 i18n relations/readiness/prFiles surfaces wired',
  await Promise.all(
    [
      '../src/components/github/issue-relations.tsx',
      '../src/components/github/pr-readiness.tsx',
      '../src/components/github/pr-files.tsx',
      '../src/i18n/en.ts',
      '../src/i18n/cs.ts',
      '../src/i18n/sk.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([relations, readiness, prFiles, en, cs, sk]) =>
      relations.includes('repository.relations.convertNote') &&
      relations.includes('repository.relations.progress') &&
      readiness.includes('repository.readiness.requiredApprovalsMet') &&
      readiness.includes('checkStateLabel(t,') &&
      prFiles.includes('repository.prFiles.viewedProgress') &&
      prFiles.includes('prFileStatusLabel(t,') &&
      en.includes('relations: {') &&
      cs.includes('readiness: {') &&
      sk.includes('prFiles: {'),
  ),
);

check(
  'slice 35 i18n code/refs surfaces wired',
  await Promise.all(
    [
      '../src/components/github/code.tsx',
      '../src/components/github/refs.tsx',
      '../src/i18n/en.ts',
      '../src/i18n/cs.ts',
      '../src/i18n/sk.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([code, refs, en, cs, sk]) =>
      code.includes('repository.code.deleteDescriptionBranch') &&
      code.includes('repository.code.symbolAria') &&
      refs.includes('repository.refs.compareSummary') &&
      refs.includes('compareStatusLabel(t,') &&
      refs.includes('prFileStatusLabel(t,') &&
      en.includes('code: {') &&
      cs.includes('refs: {') &&
      sk.includes('refs: {'),
  ),
);

check(
  'slice 36 i18n search/inbox/account surfaces wired',
  await Promise.all(
    [
      '../src/components/github/search-notifications.tsx',
      '../src/components/github/account.tsx',
      '../src/i18n/en.ts',
      '../src/i18n/cs.ts',
      '../src/i18n/sk.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([searchNotifications, account, en, cs, sk]) =>
      searchNotifications.includes('repository.globalSearch.savedName') &&
      searchNotifications.includes('repository.inbox.savedCount') &&
      searchNotifications.includes('reasonLabel(t,') &&
      account.includes('repository.accountPage.sponsorsSummary') &&
      account.includes('repository.accountPage.tokensNote') &&
      en.includes('globalSearch: {') &&
      cs.includes('inbox: {') &&
      sk.includes('accountPage: {'),
  ),
);

check(
  'slice 37 i18n projects surfaces wired',
  await Promise.all(
    [
      '../src/components/github/projects.tsx',
      '../src/components/github/project-list.tsx',
      '../src/components/github/project-items.tsx',
      '../src/i18n/en.ts',
      '../src/i18n/cs.ts',
      '../src/i18n/sk.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([projects, list, items, en, cs, sk]) =>
      projects.includes('repository.projectsPage.progress') &&
      projects.includes('projectColumnLabel(t,') &&
      projects.includes('projectStatusLabel(t,') &&
      list.includes('repository.projectsPage.createdToast') &&
      items.includes('projectKindLabel(t,') &&
      en.includes('projectsPage: {') &&
      cs.includes('projectsPage: {') &&
      sk.includes('projectsPage: {'),
  ),
);

check(
  'slice 38 i18n settings/admin surfaces wired',
  await Promise.all(
    [
      '../src/components/github/settings.tsx',
      '../src/components/github/settings-actions.tsx',
      '../src/components/github/settings-more.tsx',
      '../src/i18n/en.ts',
      '../src/i18n/cs.ts',
      '../src/i18n/sk.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([settings, actions, more, en, cs, sk]) =>
      settings.includes('repository.settingsPage.saveGeneral') &&
      settings.includes('permissionLabel(t,') &&
      actions.includes('repository.settingsPage.secretsDesc') &&
      actions.includes('visibilityLabel(t,') &&
      more.includes('repository.settingsPage.dangerTitle') &&
      more.includes('repository.settingsPage.deleteDialogTitle') &&
      en.includes('settingsPage: {') &&
      cs.includes('settingsPage: {') &&
      sk.includes('settingsPage: {'),
  ),
);

check(
  'slice 39 i18n orgs surfaces wired',
  await Promise.all(
    [
      '../src/components/github/orgs.tsx',
      '../src/components/github/org-settings.tsx',
      '../src/i18n/en.ts',
      '../src/i18n/cs.ts',
      '../src/i18n/sk.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([orgs, settings, en, cs, sk]) =>
      orgs.includes('repository.orgsPage.newTeam') &&
      orgs.includes('repository.orgsPage.removeMemberDesc') &&
      settings.includes('repository.orgsPage.privilegesTitle') &&
      settings.includes('repository.orgsPage.samlSummaryConfigured') &&
      en.includes('orgsPage: {') &&
      cs.includes('orgsPage: {') &&
      sk.includes('orgsPage: {'),
  ),
);

check(
  'slice 40 i18n remaining chrome surfaces wired',
  await Promise.all(
    [
      '../src/components/github/repo-home.tsx',
      '../src/components/github/social.tsx',
      '../src/components/github/repo-detail.tsx',
      '../src/components/github/thread-discovery.tsx',
      '../src/i18n/en.ts',
      '../src/i18n/cs.ts',
      '../src/i18n/sk.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([home, social, detail, filter, en, cs, sk]) =>
      home.includes('repository.homePage.latestCommit') &&
      social.includes('repository.socialPage.createRepository') &&
      detail.includes('repository.detailPage.createIssue') &&
      filter.includes('repository.filterBar.draftOnly') &&
      en.includes('homePage: {') &&
      cs.includes('socialPage: {') &&
      sk.includes('detailPage: {'),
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
    (await Promise.all(
      [
        '../src/components/GitHubBrowser.tsx',
        '../src/panels/GitHubPanel.tsx',
        '../src/components/github/code.tsx',
        '../src/components/github/repo-home.tsx',
      ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
    ).then(
      ([browser, panel, code, home]) =>
        browser.includes('githubAuth.data?.hostname') &&
        panel.includes('githubAuth.data?.hostname') &&
        code.includes('hostname') &&
        home.includes('githubAuth.data?.hostname'),
    )),
);

check(
  'slice 42 discussion labels/reactions/poll wired',
  await Promise.all(
    [
      '../src/server/github-discussions.ts',
      '../src/server/trpc.ts',
      '../src/components/github/discussions.tsx',
      '../src/server/github/discussion-procedures.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([server, trpc, ui, github]) =>
      server.includes('addDiscussionPollVote') &&
      server.includes('addLabelsToLabelable') &&
      trpc.includes('githubDiscussionsProcedures') &&
      ui.includes('githubDiscussionPollVote') &&
      ui.includes('normalizeReactionGroups') &&
      github.includes('reactionGroups'),
  ),
);

check(
  'slice 43 review threads resolve/suggestions/Copilot wired',
  await Promise.all(
    [
      '../src/server/github-review-threads.ts',
      '../src/server/trpc.ts',
      '../src/server/github/review-procedures.ts',
      '../src/components/github/thread-detail.tsx',
      '../src/lib/github-review-threads.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([server, trpc, github, ui, lib]) =>
      server.includes('unresolveReviewThread') &&
      server.includes('githubApplySuggestion') &&
      server.includes('COPILOT_REVIEWER_LOGIN') &&
      trpc.includes('githubReviewThreadsProcedures') &&
      github.includes('fetchReviewThreadState') &&
      ui.includes('githubApplySuggestion') &&
      ui.includes('githubRequestCopilotReview') &&
      lib.includes('copilot-pull-request-reviewer[bot]'),
  ),
);

check(
  'slice 44 dependabot fix PR wired',
  await Promise.all(
    [
      '../src/server/github-security.ts',
      '../src/components/github/security.tsx',
      '../src/lib/github-dependabot-fix.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([server, ui, lib]) =>
      server.includes('githubDependabotCreateFixPr') &&
      server.includes('bumpManifestDependency') &&
      ui.includes('githubDependabotCreateFixPr') &&
      lib.includes('dependabotFixBranchName'),
  ),
);

check(
  'slice 45 discussion comment actions wired',
  await Promise.all(
    [
      '../src/server/github-discussions.ts',
      '../src/server/github/discussion-procedures.ts',
      '../src/components/github/discussions.tsx',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([server, github, ui]) =>
      server.includes('githubUpdateDiscussionComment') &&
      server.includes('githubDeleteDiscussionComment') &&
      server.includes('... on DiscussionComment') &&
      github.includes('viewerCanUpdate') &&
      ui.includes('commentActions') &&
      ui.includes('githubDeleteDiscussionComment'),
  ),
);

check(
  'slice 46 review comment actions wired',
  await Promise.all(
    [
      '../src/server/github-review-threads.ts',
      '../src/server/github/review-procedures.ts',
      '../src/components/github/thread-detail.tsx',
      '../src/lib/github-review-threads.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([server, github, ui, lib]) =>
      server.includes('githubUpdateReviewComment') &&
      server.includes('githubDeleteReviewComment') &&
      server.includes('createForPullRequestReviewComment') &&
      server.includes('deleteForPullRequestReviewComment') &&
      github.includes('normalizeReviewCommentReactions') &&
      github.includes('viewerLogin') &&
      ui.includes('githubReviewCommentReaction') &&
      ui.includes('isOwnReviewComment') &&
      lib.includes('REVIEW_COMMENT_REACTIONS'),
  ),
);

check(
  'slice 47 comment minimize wired',
  await Promise.all(
    [
      '../src/server/github-comment-minimize.ts',
      '../src/server/github-minimized-states.ts',
      '../src/server/github/review-procedures.ts',
      '../src/server/github/discussion-procedures.ts',
      '../src/components/github/comment-minimize.tsx',
      '../src/lib/github-comment-minimize.ts',
    ].map((path) => Bun.file(new URL(path, import.meta.url)).text()),
  ).then(
    ([server, states, github, discussion, ui, lib]) =>
      server.includes('githubMinimizeComment') &&
      server.includes('githubUnminimizeComment') &&
      server.includes('minimizeComment') &&
      states.includes('on Minimizable') &&
      github.includes('fetchCommentMinimizedStates') &&
      discussion.includes('viewerCanMinimize') &&
      ui.includes('githubMinimizeComment') &&
      lib.includes('COMMENT_MINIMIZE_CLASSIFIERS'),
  ),
);

console.log(`github-smoke: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);

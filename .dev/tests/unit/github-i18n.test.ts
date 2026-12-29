import { describe, expect, test } from 'bun:test';
import cs from '../../../packages/client/src/i18n/cs';
import en from '../../../packages/client/src/i18n/en';
import sk from '../../../packages/client/src/i18n/sk';
import {
  flattenTranslations,
  type TranslationTree,
} from '../../../packages/client/src/lib/i18n-parity/flatten-translations';

const locales = {
  en: flattenTranslations(en as TranslationTree),
  cs: flattenTranslations(cs as TranslationTree),
  sk: flattenTranslations(sk as TranslationTree),
};

/** Count strings ship CLDR plural variants (key_one/_few/_many/_other)
 * instead of the bare key; resolve every shipped form of a key. */
function formsOf(flat: Record<string, string>, key: string): string[] {
  return [key, `${key}_one`, `${key}_few`, `${key}_many`, `${key}_other`].filter(
    (form) => form in flat,
  );
}

describe('github i18n (Repository slices 27-40)', () => {
  test('github namespace exists with identical keys in EN/CS/SK', () => {
    const keys = Object.fromEntries(
      Object.entries(locales).map(([locale, flat]) => [
        locale,
        Object.keys(flat)
          .filter((key) => key.startsWith('repository.'))
          .sort(),
      ]),
    );
    expect(keys.en!.length).toBeGreaterThan(1500);
    expect(keys.cs).toEqual(keys.en);
    expect(keys.sk).toEqual(keys.en);
  });

  test('all 16 repository tab labels are localised', () => {
    const tabs = [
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
    ];
    for (const tab of tabs) {
      for (const flat of Object.values(locales)) {
        expect(flat[`repository.tab.${tab}`]?.trim()).toBeTruthy();
      }
    }
    // Tab labels actually translate, not copy English everywhere.
    expect(locales.cs['repository.tab.overview']).not.toBe(locales.en['repository.tab.overview']);
    expect(locales.sk['repository.tab.files']).not.toBe(locales.en['repository.tab.files']);
  });

  test('interpolated strings keep the same placeholders per locale', () => {
    for (const key of [
      'repository.notificationsCount',
      'repository.repositoryCount',
      'repository.noRepositoriesMatch',
      'repository.clonedIntoWorkspace',
      'repository.pushed',
      'repository.commented',
      'repository.discovery.imported',
      'repository.discovery.refsMirrored',
      'repository.discovery.pinnedSummary',
      'repository.wiki.pageCreated',
      'repository.wiki.deletePageDescription',
      'repository.discussion.created',
      'repository.discussion.commentsCount',
      'repository.gist.noMatch',
      'repository.gist.updatedFiles',
      'repository.gist.createdUpdated',
      'repository.thread.opened',
      'repository.thread.startPending',
      'repository.thread.queuedNotice',
      'repository.thread.branchDeleted',
      'repository.thread.blockedBy',
      'repository.actions.updated',
      'repository.actions.deleteRun',
      'repository.actions.activeCaches',
      'repository.actions.cacheAccessed',
      'repository.actions.usageSummary',
      'repository.actions.workflowSavedTo',
      'repository.security.couldNotLoadAlerts',
      'repository.security.noAlertsInState',
      'repository.security.openedUpdated',
      'repository.security.dismissAlertTitle',
      'repository.security.policyTitlePath',
      'repository.security.advisoryUpdated',
      'repository.security.packagesCount',
      'repository.security.reviewSummary',
      'repository.security.languagesList',
      'repository.security.noRequestsInState',
      'repository.insights.commitActivitySummary',
      'repository.insights.ownerShare',
      'repository.insights.busiest',
      'repository.insights.viewsSummary',
      'repository.insights.forkPushed',
      'repository.packages.allOwnerPackages',
      'repository.packages.summary',
      'repository.packages.deleteConfirm',
      'repository.packages.noVersions',
      'repository.releases.published',
      'repository.releases.downloads',
      'repository.releases.compareSummary',
      'repository.releases.moreCommits',
      'repository.codespaces.used',
      'repository.codespaces.start',
      'repository.codespaces.deleteSecret',
      'repository.copilot.seatsCount',
      'repository.copilot.seatsSummary',
      'repository.copilot.activeIn',
      'repository.connectDialog.connectedAs',
      'repository.connectDialog.openDevice',
      'repository.connectDialog.expiresIn',
      'repository.connectDialog.disconnectNote',
      'repository.relations.branchCreated',
      'repository.relations.progress',
      'repository.relations.transferredTo',
      'repository.readiness.behindMany',
      'repository.readiness.requiredApprovalsMet',
      'repository.readiness.codeOwners',
      'repository.readiness.annotationsMany',
      'repository.prFiles.viewedProgress',
      'repository.prFiles.markViewed',
      'repository.prFiles.expandFile',
      'repository.code.copied',
      'repository.code.symbolAria',
      'repository.code.geoJsonSummary',
      'repository.code.stlSummary',
      'repository.code.deleteDescriptionBranch',
      'repository.refs.fromRef',
      'repository.refs.compareSummary',
      'repository.refs.protectionTitle',
      'repository.refs.changedFiles',
      'repository.refs.branchToPr',
      'repository.globalSearch.savedName',
      'repository.globalSearch.removeSaved',
      'repository.globalSearch.noResults',
      'repository.globalSearch.resultsCount',
      'repository.globalSearch.page',
      'repository.inbox.savedCount',
      'repository.accountPage.addedAgo',
      'repository.accountPage.deleteSshKey',
      'repository.accountPage.deleteGpgKey',
      'repository.accountPage.deleteEmail',
      'repository.accountPage.sponsorsSummary',
      'repository.accountPage.perMonth',
      'repository.accountPage.removeSocial',
      'repository.projectsPage.createdToast',
      'repository.projectsPage.itemsUpdated',
      'repository.projectsPage.couldNotSetField',
      'repository.projectsPage.notFoundDetail',
      'repository.projectsPage.progress',
      'repository.projectsPage.showing',
      'repository.projectsPage.groupBy',
      'repository.projectsPage.fieldsCount',
      'repository.projectsPage.renameFieldAria',
      'repository.settingsPage.removeCollaboratorAria',
      'repository.settingsPage.invitedAgo',
      'repository.settingsPage.enforcementAria',
      'repository.settingsPage.deleteRulesetAria',
      'repository.settingsPage.updatedAgo',
      'repository.settingsPage.deleteSecretAria',
      'repository.settingsPage.waitBadge',
      'repository.settingsPage.reviewersBadge',
      'repository.settingsPage.addedAgo',
      'repository.settingsPage.expiresAt',
      'repository.settingsPage.transferredToast',
      'repository.settingsPage.deleteDialogTitle',
    ]) {
      // Every shipped form (bare or CLDR plural variant) keeps the
      // same placeholders in every locale.
      const forms = formsOf(locales.en, key);
      expect(forms.length).toBeGreaterThan(0);
      for (const form of forms) {
        const placeholders = Object.values(locales).map((flat) =>
          [...(flat[form] ?? '').matchAll(/\{\{\s*(\w+)/g)].map((match) => match[1]).sort(),
        );
        expect(placeholders[1]).toEqual(placeholders[0]);
        expect(placeholders[2]).toEqual(placeholders[0]);
        expect(placeholders[0]!.length).toBeGreaterThan(0);
      }
    }
  });

  test('slice 28 surfaces are localised and actually translated', () => {
    for (const prefix of [
      'repository.discovery.',
      'repository.wiki.',
      'repository.discussion.',
      'repository.gist.',
    ]) {
      const count = Object.keys(locales.en).filter((key) => key.startsWith(prefix)).length;
      expect(count).toBeGreaterThan(25);
    }
    // The nav label stays a string beside the discovery namespace.
    expect(locales.en['repository.explore']).toBe('Explore');
    expect(locales.cs['repository.wiki.newPage']).not.toBe(locales.en['repository.wiki.newPage']);
    expect(locales.sk['repository.discussion.newDiscussion']).not.toBe(
      locales.en['repository.discussion.newDiscussion'],
    );
    expect(locales.cs['repository.gist.newGist']).not.toBe(locales.en['repository.gist.newGist']);
  });

  test('slice 29 thread surfaces are localised and actually translated', () => {
    const count = Object.keys(locales.en).filter((key) =>
      key.startsWith('repository.thread.'),
    ).length;
    expect(count).toBeGreaterThan(100);
    expect(locales.cs['repository.thread.closeIssue']).not.toBe(
      locales.en['repository.thread.closeIssue'],
    );
    expect(locales.sk['repository.thread.review']).not.toBe(locales.en['repository.thread.review']);
    expect(locales.cs['repository.thread.labels']).not.toBe(locales.en['repository.thread.labels']);
  });

  test('slice 30 actions surfaces are localised and actually translated', () => {
    const count = Object.keys(locales.en).filter((key) =>
      key.startsWith('repository.actions.'),
    ).length;
    expect(count).toBeGreaterThan(100);
    expect(locales.cs['repository.actions.runWorkflow']).not.toBe(
      locales.en['repository.actions.runWorkflow'],
    );
    expect(locales.sk['repository.actions.workflowRuns']).not.toBe(
      locales.en['repository.actions.workflowRuns'],
    );
    expect(locales.cs['repository.actions.selfHostedRunners']).not.toBe(
      locales.en['repository.actions.selfHostedRunners'],
    );
    // Tab label stays a string beside the actions namespace.
    expect(locales.en['repository.tab.actions']).toBe('Actions');
  });

  test('slice 31 security surfaces are localised and actually translated', () => {
    const count = Object.keys(locales.en).filter((key) =>
      key.startsWith('repository.security.'),
    ).length;
    expect(count).toBeGreaterThan(150);
    expect(locales.cs['repository.security.sectionAlerts']).not.toBe(
      locales.en['repository.security.sectionAlerts'],
    );
    expect(locales.sk['repository.security.privateReporting']).not.toBe(
      locales.en['repository.security.privateReporting'],
    );
    expect(locales.cs['repository.security.dependencyGraph']).not.toBe(
      locales.en['repository.security.dependencyGraph'],
    );
    expect(locales.sk['repository.security.sectionBypass']).not.toBe(
      locales.en['repository.security.sectionBypass'],
    );
    // Tab label stays a string beside the security namespace.
    expect(locales.en['repository.tab.security']).toBe('Security');
  });

  test('slice 32 insights/packages/releases surfaces are localised and actually translated', () => {
    for (const prefix of ['repository.insights.', 'repository.packages.', 'repository.releases.']) {
      const count = Object.keys(locales.en).filter((key) => key.startsWith(prefix)).length;
      expect(count).toBeGreaterThan(30);
    }
    expect(locales.cs['repository.insights.contributors']).not.toBe(
      locales.en['repository.insights.contributors'],
    );
    expect(locales.sk['repository.insights.dayMonday']).not.toBe(
      locales.en['repository.insights.dayMonday'],
    );
    expect(locales.cs['repository.packages.deletePackage']).not.toBe(
      locales.en['repository.packages.deletePackage'],
    );
    expect(locales.sk['repository.releases.newRelease']).not.toBe(
      locales.en['repository.releases.newRelease'],
    );
    expect(locales.cs['repository.releases.compareTags']).not.toBe(
      locales.en['repository.releases.compareTags'],
    );
    // Tab labels stay strings beside the new namespaces.
    expect(locales.en['repository.tab.insights']).toBe('Insights');
    expect(locales.en['repository.tab.packages']).toBe('Packages');
    expect(locales.en['repository.tab.releases']).toBe('Releases');
  });

  test('slice 33 codespaces/copilot/connect surfaces are localised and actually translated', () => {
    for (const prefix of [
      'repository.codespaces.',
      'repository.copilot.',
      'repository.connectDialog.',
    ]) {
      const count = Object.keys(locales.en).filter((key) => key.startsWith(prefix)).length;
      expect(count).toBeGreaterThan(25);
    }
    expect(locales.cs['repository.codespaces.newCodespace']).not.toBe(
      locales.en['repository.codespaces.newCodespace'],
    );
    expect(locales.sk['repository.codespaces.secretsTitle']).not.toBe(
      locales.en['repository.codespaces.secretsTitle'],
    );
    expect(locales.cs['repository.copilot.assignSeats']).not.toBe(
      locales.en['repository.copilot.assignSeats'],
    );
    expect(locales.sk['repository.copilot.noOrgs']).not.toBe(
      locales.en['repository.copilot.noOrgs'],
    );
    expect(locales.cs['repository.connectDialog.title']).not.toBe(
      locales.en['repository.connectDialog.title'],
    );
    expect(locales.sk['repository.connectDialog.waiting']).not.toBe(
      locales.en['repository.connectDialog.waiting'],
    );
    // The connect nav label stays a string beside the connectDialog namespace.
    expect(locales.en['repository.connect']).toBe('Connect GitHub');
  });

  test('slice 34 relations/readiness/prFiles surfaces are localised and actually translated', () => {
    for (const prefix of [
      'repository.relations.',
      'repository.readiness.',
      'repository.prFiles.',
    ]) {
      const count = Object.keys(locales.en).filter((key) => key.startsWith(prefix)).length;
      expect(count).toBeGreaterThan(20);
    }
    expect(locales.cs['repository.relations.title']).not.toBe(
      locales.en['repository.relations.title'],
    );
    expect(locales.sk['repository.relations.convertToDiscussion']).not.toBe(
      locales.en['repository.relations.convertToDiscussion'],
    );
    expect(locales.cs['repository.readiness.enableAutoMerge']).not.toBe(
      locales.en['repository.readiness.enableAutoMerge'],
    );
    expect(locales.sk['repository.readiness.rerunFailedJobs']).not.toBe(
      locales.en['repository.readiness.rerunFailedJobs'],
    );
    expect(locales.cs['repository.prFiles.ignoreWhitespace']).not.toBe(
      locales.en['repository.prFiles.ignoreWhitespace'],
    );
    expect(locales.sk['repository.prFiles.changedFiles']).not.toBe(
      locales.en['repository.prFiles.changedFiles'],
    );
  });
  test('slice 35 code/refs surfaces are localised and actually translated', () => {
    for (const prefix of ['repository.code.', 'repository.refs.']) {
      const count = Object.keys(locales.en).filter((key) => key.startsWith(prefix)).length;
      expect(count).toBeGreaterThan(50);
    }
    expect(locales.cs['repository.code.copyRaw']).not.toBe(locales.en['repository.code.copyRaw']);
    expect(locales.sk['repository.code.modeHistory']).not.toBe(
      locales.en['repository.code.modeHistory'],
    );
    expect(locales.cs['repository.refs.createBranch']).not.toBe(
      locales.en['repository.refs.createBranch'],
    );
    expect(locales.sk['repository.refs.noTags']).not.toBe(locales.en['repository.refs.noTags']);
    expect(locales.cs['repository.refs.compareDiverged']).not.toBe(
      locales.en['repository.refs.compareDiverged'],
    );
  });

  test('slice 36 search/inbox/account surfaces are localised and actually translated', () => {
    for (const prefix of [
      'repository.globalSearch.',
      'repository.inbox.',
      'repository.accountPage.',
    ]) {
      const count = Object.keys(locales.en).filter((key) => key.startsWith(prefix)).length;
      expect(count).toBeGreaterThan(45);
    }
    expect(locales.cs['repository.globalSearch.syntaxHelp']).not.toBe(
      locales.en['repository.globalSearch.syntaxHelp'],
    );
    expect(locales.sk['repository.globalSearch.typeRepositories']).not.toBe(
      locales.en['repository.globalSearch.typeRepositories'],
    );
    expect(locales.cs['repository.inbox.markAllRead']).not.toBe(
      locales.en['repository.inbox.markAllRead'],
    );
    expect(locales.sk['repository.inbox.bucketYesterday']).not.toBe(
      locales.en['repository.inbox.bucketYesterday'],
    );
    expect(locales.cs['repository.accountPage.addSshKey']).not.toBe(
      locales.en['repository.accountPage.addSshKey'],
    );
    expect(locales.sk['repository.accountPage.blockedTitle']).not.toBe(
      locales.en['repository.accountPage.blockedTitle'],
    );
    // Nav labels stay strings beside the new namespaces.
    expect(locales.en['repository.notifications']).toBe('Notifications');
    expect(locales.en['repository.account']).toBe('Account');
    expect(locales.en['repository.search']).toBe('Search');
  });

  test('slice 37 projects surfaces are localised and actually translated', () => {
    const count = Object.keys(locales.en).filter((key) =>
      key.startsWith('repository.projectsPage.'),
    ).length;
    expect(count).toBeGreaterThan(120);
    expect(locales.cs['repository.projectsPage.create']).not.toBe(
      locales.en['repository.projectsPage.create'],
    );
    expect(locales.sk['repository.projectsPage.layoutBoard']).not.toBe(
      locales.en['repository.projectsPage.layoutBoard'],
    );
    expect(locales.cs['repository.projectsPage.addDraft']).not.toBe(
      locales.en['repository.projectsPage.addDraft'],
    );
    expect(locales.sk['repository.projectsPage.statusOnTrack']).not.toBe(
      locales.en['repository.projectsPage.statusOnTrack'],
    );
    expect(locales.cs['repository.projectsPage.workflowsNote']).not.toBe(
      locales.en['repository.projectsPage.workflowsNote'],
    );
    // Nav label stays a string beside the new namespace.
    expect(locales.en['repository.projects']).toBe('Projects');
  });

  test('slice 38 settings/admin surfaces are localised and actually translated', () => {
    const count = Object.keys(locales.en).filter((key) =>
      key.startsWith('repository.settingsPage.'),
    ).length;
    expect(count).toBeGreaterThan(200);
    expect(locales.cs['repository.settingsPage.saveGeneral']).not.toBe(
      locales.en['repository.settingsPage.saveGeneral'],
    );
    expect(locales.sk['repository.settingsPage.addCollaborator']).not.toBe(
      locales.en['repository.settingsPage.addCollaborator'],
    );
    expect(locales.cs['repository.settingsPage.dangerTitle']).not.toBe(
      locales.en['repository.settingsPage.dangerTitle'],
    );
    expect(locales.sk['repository.settingsPage.secretsDesc']).not.toBe(
      locales.en['repository.settingsPage.secretsDesc'],
    );
    expect(locales.cs['repository.settingsPage.ruleDeletion']).not.toBe(
      locales.en['repository.settingsPage.ruleDeletion'],
    );
    // Tab label stays a string beside the new namespace.
    expect(locales.en['repository.tab.settings']).toBe('Settings');
  });

  test('slice 39 orgs surfaces are localised and actually translated', () => {
    const count = Object.keys(locales.en).filter((key) =>
      key.startsWith('repository.orgsPage.'),
    ).length;
    expect(count).toBeGreaterThan(200);
    expect(locales.cs['repository.orgsPage.newTeam']).not.toBe(
      locales.en['repository.orgsPage.newTeam'],
    );
    expect(locales.sk['repository.orgsPage.addMember']).not.toBe(
      locales.en['repository.orgsPage.addMember'],
    );
    expect(locales.cs['repository.orgsPage.privilegesTitle']).not.toBe(
      locales.en['repository.orgsPage.privilegesTitle'],
    );
    expect(locales.sk['repository.orgsPage.samlTitle']).not.toBe(
      locales.en['repository.orgsPage.samlTitle'],
    );
    expect(locales.cs['repository.orgsPage.privMembersCanCreateRepositoriesLabel']).not.toBe(
      locales.en['repository.orgsPage.privMembersCanCreateRepositoriesLabel'],
    );
    // Interpolated keys keep placeholders in every locale.
    for (const locale of [locales.en, locales.cs, locales.sk]) {
      expect(locale['repository.orgsPage.removeMemberDesc']).toContain('{{username}}');
      expect(locale['repository.orgsPage.removeMemberDesc']).toContain('{{org}}');
      expect(locale['repository.orgsPage.samlSummaryConfigured_other']).toContain('{{count}}');
    }
  });
  test('slice 40 remaining chrome surfaces are localised and actually translated', () => {
    const count = Object.keys(locales.en).filter((key) =>
      /repository\.(homePage|socialPage|detailPage|filterBar)\./.test(key),
    ).length;
    expect(count).toBeGreaterThan(150);
    expect(locales.cs['repository.homePage.latestCommit']).not.toBe(
      locales.en['repository.homePage.latestCommit'],
    );
    expect(locales.sk['repository.socialPage.createRepository']).not.toBe(
      locales.en['repository.socialPage.createRepository'],
    );
    expect(locales.cs['repository.detailPage.createIssue']).not.toBe(
      locales.en['repository.detailPage.createIssue'],
    );
    expect(locales.sk['repository.filterBar.draftOnly']).not.toBe(
      locales.en['repository.filterBar.draftOnly'],
    );
    for (const locale of [locales.en, locales.cs, locales.sk]) {
      expect(locale['repository.homePage.copied']).toContain('{{label}}');
      expect(locale['repository.socialPage.forkedTo']).toContain('{{name}}');
      expect(locale['repository.detailPage.issueCreated']).toContain('{{number}}');
      expect(locale['repository.detailPage.matching_other']).toContain('{{count}}');
      expect(locale['repository.detailPage.matching_other']).toContain('{{query}}');
    }
  });
});
